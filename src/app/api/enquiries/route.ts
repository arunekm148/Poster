import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionFromRequest, isStaffSession } from "@/lib/session";
import {
  ensureMarketingCategorySchema,
  resolveEnquiryBusinessCategory,
} from "@/lib/marketingCategories";

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

const ALLOWED_BUSINESS_TYPES = [
  "HEALTH",
  "MOTOR",
  "LIFE",
  "OTHER",
] as const;

const ALLOWED_ENQUIRY_STATUSES = [
  "NEW",
  "FOLLOW_UP",
  "CONVERTED",
  "LOST",
  "CLOSED",
] as const;

type BusinessType =
  (typeof ALLOWED_BUSINESS_TYPES)[number];

type EnquiryStatus =
  (typeof ALLOWED_ENQUIRY_STATUSES)[number];

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function parseDate(
  value: unknown
): Date | null {
  if (!value) {
    return null;
  }

  const text =
    String(value).trim();

  if (!text) {
    return null;
  }

  const dateString =
    text.includes("T")
      ? text
      : `${text}T00:00:00.000Z`;

  const date =
    new Date(dateString);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return null;
  }

  return date;
}

function cleanNullableText(
  value: unknown
): string | null {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(value).trim();

  return text || null;
}

/* -------------------------------------------------------------------------- */
/* VALIDATE USER                                                              */
/* -------------------------------------------------------------------------- */

async function validateUser(
  userId: string
) {
  const user =
    await prisma.user.findUnique({
      where: {
        id: userId,
      },

      select: {
        id: true,
        isActive: true,
      },
    });

  if (!user) {
    return {
      ok: false as const,

      response:
        NextResponse.json(
          {
            success: false,
            message:
              "Agent account not found.",
          },
          {
            status: 404,
          }
        ),
    };
  }

  if (!user.isActive) {
    return {
      ok: false as const,

      response:
        NextResponse.json(
          {
            success: false,
            message:
              "Agent account is inactive.",
          },
          {
            status: 403,
          }
        ),
    };
  }

  return {
    ok: true as const,
    user,
  };
}

/* -------------------------------------------------------------------------- */
/* CUSTOMER SELECT                                                            */
/* -------------------------------------------------------------------------- */

const customerSelect = {
  id: true,
  customerId: true,
  name: true,
  phone: true,
  email: true,
} as const;

/* -------------------------------------------------------------------------- */
/* FOLLOW-UP SELECT                                                           */
/* -------------------------------------------------------------------------- */
/*
 * IMPORTANT:
 *
 * Enquiries should not load the complete FollowUp model.
 *
 * The FollowUp module now contains additional history / creator fields.
 * The enquiry module only needs these stable fields.
 */

const enquiryFollowUpSelect = {
  id: true,
  userId: true,
  customerId: true,
  enquiryId: true,

  comment: true,

  followUpDate: true,
  nextFollowUpDate: true,

  status: true,
  outcome: true,

  lostReason: true,
  cancellationReason: true,

  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const enquiryStaffSelect = {
  id: true,
  name: true,
  staffCode: true,
  staffRole: true,
} as const;

const enquirySubAgentSelect = {
  id: true,
  name: true,
  code: true,
  phone: true,
} as const;

async function getActiveStaffFromRequest(
  request: NextRequest,
  userId: string
) {
  try {
    const session = getSessionFromRequest(request);
    if (
      session &&
      isStaffSession(session) &&
      session.userId === userId &&
      session.staffId
    ) {
      return await prisma.staff.findFirst({
        where: {
          id: session.staffId,
          userId,
          isActive: true,
        },
        select: enquiryStaffSelect,
      });
    }
  } catch {
    // Fallback cleanly to Agent/Admin session when staff session cannot be read
  }

  return null;
}

function staffEnquiryScope(staffId: string) {
  return {
    OR: [
      { originStaffId: staffId },
      { assignedStaffId: staffId },
      { originSupervisorId: staffId },
      { assignedSupervisorId: staffId },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* GET ENQUIRIES / SINGLE ENQUIRY                                             */
/* -------------------------------------------------------------------------- */

export async function GET(
  request: NextRequest
) {
  try {
    await ensureMarketingCategorySchema();

    const {
      searchParams,
    } =
      new URL(
        request.url
      );

    const userId =
      searchParams
        .get("userId")
        ?.trim() ||
      "";

    const customerId =
      searchParams
        .get("customerId")
        ?.trim() ||
      "";

    const enquiryId =
      searchParams
        .get("id")
        ?.trim() ||
      "";

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "User ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const userCheck =
      await validateUser(
        userId
      );

    if (!userCheck.ok) {
      return userCheck.response;
    }

    const activeStaff = await getActiveStaffFromRequest(request, userId);

    /* ---------------------------------------------------------------------- */
    /* SINGLE ENQUIRY                                                         */
    /* ---------------------------------------------------------------------- */

    if (enquiryId) {
      const enquiry =
        await prisma.enquiry.findFirst({
          where: {
            id: enquiryId,
            userId,
            isActive: true,
            ...(activeStaff ? staffEnquiryScope(activeStaff.id) : {}),
          },

          include: {
            customer: {
              select:
                customerSelect,
            },

            originStaff: {
              select:
                enquiryStaffSelect,
            },

            assignedStaff: {
              select:
                enquiryStaffSelect,
            },

            originSupervisor: {
              select:
                enquiryStaffSelect,
            },

            assignedSupervisor: {
              select:
                enquiryStaffSelect,
            },

            originSubAgent: {
              select:
                enquirySubAgentSelect,
            },

            assignedSubAgent: {
              select:
                enquirySubAgentSelect,
            },

            followUps: {
              select:
                enquiryFollowUpSelect,

              orderBy: {
                createdAt:
                  "desc",
              },
            },
          },
        });

      if (!enquiry) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Enquiry not found.",
          },
          {
            status: 404,
          }
        );
      }

      return NextResponse.json(
        {
          success: true,
          viewer: {
            isStaff: Boolean(activeStaff),
            staffId: activeStaff?.id || null,
            staffName: activeStaff?.name || null,
          },
          enquiry,
        },
        {
          status: 200,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* ENQUIRY LIST                                                           */
    /* ---------------------------------------------------------------------- */

    const enquiries =
      await prisma.enquiry.findMany({
        where: {
          userId,
          isActive: true,
          ...(activeStaff ? staffEnquiryScope(activeStaff.id) : {}),

          ...(customerId
            ? {
                customerId,
              }
            : {}),
        },

        include: {
          customer: {
            select:
              customerSelect,
          },

          originStaff: {
            select:
              enquiryStaffSelect,
          },

          assignedStaff: {
            select:
              enquiryStaffSelect,
          },

          originSupervisor: {
            select:
              enquiryStaffSelect,
          },

          assignedSupervisor: {
            select:
              enquiryStaffSelect,
          },

          originSubAgent: {
            select:
              enquirySubAgentSelect,
          },

          assignedSubAgent: {
            select:
              enquirySubAgentSelect,
          },

          /*
           * Only the latest follow-up is required
           * for the enquiry listing.
           */

          followUps: {
            select:
              enquiryFollowUpSelect,

            orderBy: {
              createdAt:
                "desc",
            },

            take: 1,
          },
        },

        orderBy: {
          createdAt:
            "desc",
        },
      });

    return NextResponse.json(
      {
        success: true,
        viewer: {
          isStaff: Boolean(activeStaff),
          staffId: activeStaff?.id || null,
          staffName: activeStaff?.name || null,
        },
        enquiries,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "GET ENQUIRIES ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to load enquiries.",
      },
      {
        status: 500,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* CREATE ENQUIRY                                                             */
/* -------------------------------------------------------------------------- */

export async function POST(
  request: NextRequest
) {
  try {
    await ensureMarketingCategorySchema();

    const body =
      await request.json();

    const userId =
      String(
        body.userId ||
        ""
      ).trim();

    const customerId =
      String(
        body.customerId ||
        ""
      ).trim();

    const businessType =
      String(
        body.businessType ||
        ""
      )
        .trim()
        .toUpperCase();

    const requirement =
      cleanNullableText(
        body.requirement
      );

    const remarks =
      cleanNullableText(
        body.remarks
      );

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "User ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    if (!customerId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Customer is required.",
        },
        {
          status: 400,
        }
      );
    }

    const resolvedBusiness = resolveEnquiryBusinessCategory(
      body.businessType,
      body.businessCategory
    );

    if (!resolvedBusiness) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please select a Business Type or Marketing Category.",
        },
        {
          status: 400,
        }
      );
    }

    const validBusinessType =
      resolvedBusiness.businessType as BusinessType;
    const validBusinessCategory =
      resolvedBusiness.businessCategory;

    const userCheck =
      await validateUser(
        userId
      );

    if (!userCheck.ok) {
      return userCheck.response;
    }

    const customer =
      await prisma.customer.findFirst({
        where: {
          id: customerId,
          userId,
          isActive: true,
        },

        select: {
          id: true,
          customerId: true,
          name: true,
        },
      });

    if (!customer) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Customer not found for this agent.",
        },
        {
          status: 404,
        }
      );
    }

    let nextFollowUpDate:
      | Date
      | null =
      null;

    if (
      body.nextFollowUpDate !==
        undefined &&
      body.nextFollowUpDate !==
        null &&
      body.nextFollowUpDate !==
        ""
    ) {
      nextFollowUpDate =
        parseDate(
          body.nextFollowUpDate
        );

      if (!nextFollowUpDate) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Please enter a valid next follow-up date.",
          },
          {
            status: 400,
          }
        );
      }
    }

    let enquiryDate =
      new Date();

    if (
      body.enquiryDate !==
        undefined &&
      body.enquiryDate !==
        null &&
      body.enquiryDate !==
        ""
    ) {
      const parsedEnquiryDate =
        parseDate(
          body.enquiryDate
        );

      if (!parsedEnquiryDate) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Please enter a valid enquiry date.",
          },
          {
            status: 400,
          }
        );
      }

      enquiryDate =
        parsedEnquiryDate;
    }

    const activeStaff =
      await getActiveStaffFromRequest(
        request,
        userId
      );

    const isSupervisorStaff =
      activeStaff?.staffRole ===
      "SUPERVISOR";

    const requestedSubAgentId =
      cleanNullableText(
        body.subAgentId
      );

    let validSubAgentId:
      | string
      | null = null;

    if (requestedSubAgentId) {
      const subAgentRecord =
        await prisma.subAgent.findFirst({
          where: {
            id: requestedSubAgentId,
            userId,
            isActive: true,
          },
          select: {
            id: true,
          },
        });

      if (!subAgentRecord) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Selected Sub-Agent was not found or is inactive.",
          },
          {
            status: 404,
          }
        );
      }

      validSubAgentId =
        subAgentRecord.id;
    }

    const enquiry =
      await prisma.enquiry.create({
        data: {
          userId,
          customerId,

          businessType:
            validBusinessType,

          businessCategory:
            validBusinessCategory,

          requirement,
          remarks,

          status:
            "NEW",

          enquiryDate,

          nextFollowUpDate,

          originStaffId:
            activeStaff &&
            !isSupervisorStaff
              ? activeStaff.id
              : null,

          assignedStaffId:
            activeStaff &&
            !isSupervisorStaff
              ? activeStaff.id
              : null,

          originSupervisorId:
            activeStaff &&
            isSupervisorStaff
              ? activeStaff.id
              : null,

          assignedSupervisorId:
            activeStaff &&
            isSupervisorStaff
              ? activeStaff.id
              : null,

          originSubAgentId:
            validSubAgentId,

          assignedSubAgentId:
            validSubAgentId,

          isActive:
            true,
        },

        include: {
          customer: {
            select:
              customerSelect,
          },

          originStaff: {
            select:
              enquiryStaffSelect,
          },

          assignedStaff: {
            select:
              enquiryStaffSelect,
          },

          originSupervisor: {
            select:
              enquiryStaffSelect,
          },

          assignedSupervisor: {
            select:
              enquiryStaffSelect,
          },

          originSubAgent: {
            select:
              enquirySubAgentSelect,
          },

          assignedSubAgent: {
            select:
              enquirySubAgentSelect,
          },

          followUps: {
            select:
              enquiryFollowUpSelect,

            orderBy: {
              createdAt:
                "desc",
            },
          },
        },
      });

    return NextResponse.json(
      {
        success: true,

        message:
          "Enquiry saved successfully.",

        enquiry,
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    console.error(
      "CREATE ENQUIRY ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to save enquiry.",
      },
      {
        status: 500,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* UPDATE ENQUIRY                                                             */
/* -------------------------------------------------------------------------- */

export async function PUT(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const id =
      String(
        body.id ||
        ""
      ).trim();

    const userId =
      String(
        body.userId ||
        ""
      ).trim();

    const businessType =
      String(
        body.businessType ||
        ""
      )
        .trim()
        .toUpperCase();

    const requestedStatus =
      String(
        body.status ||
        ""
      )
        .trim()
        .toUpperCase();

    const requirement =
      cleanNullableText(
        body.requirement
      );

    const remarks =
      cleanNullableText(
        body.remarks
      );

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Enquiry ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "User ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const resolvedBusiness = resolveEnquiryBusinessCategory(
      body.businessType,
      body.businessCategory
    );

    if (!resolvedBusiness) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please select a Business Type or Marketing Category.",
        },
        {
          status: 400,
        }
      );
    }

    const validBusinessType =
      resolvedBusiness.businessType as BusinessType;
    const validBusinessCategory =
      resolvedBusiness.businessCategory;

    const userCheck =
      await validateUser(
        userId
      );

    if (!userCheck.ok) {
      return userCheck.response;
    }

    const activeStaff = await getActiveStaffFromRequest(request, userId);

    const existing =
      await prisma.enquiry.findFirst({
        where: {
          id,
          userId,
          isActive: true,
          ...(activeStaff ? staffEnquiryScope(activeStaff.id) : {}),
        },

        select: {
          id: true,
          customerId: true,
          status: true,
          enquiryDate: true,
          nextFollowUpDate:
            true,
          convertedAt:
            true,
          closedAt:
            true,
        },
      });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Enquiry not found.",
        },
        {
          status: 404,
        }
      );
    }

    const statusToUse =
      requestedStatus ||
      String(
        existing.status
      ).toUpperCase();

    if (
      !ALLOWED_ENQUIRY_STATUSES.includes(
        statusToUse as EnquiryStatus
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Invalid enquiry status.",
        },
        {
          status: 400,
        }
      );
    }

    const validStatus =
      statusToUse as EnquiryStatus;

    let enquiryDate =
      existing.enquiryDate;

    if (
      body.enquiryDate !==
        undefined &&
      body.enquiryDate !==
        null &&
      body.enquiryDate !==
        ""
    ) {
      const parsedEnquiryDate =
        parseDate(
          body.enquiryDate
        );

      if (!parsedEnquiryDate) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Please enter a valid enquiry date.",
          },
          {
            status: 400,
          }
        );
      }

      enquiryDate =
        parsedEnquiryDate;
    }

    let nextFollowUpDate =
      existing.nextFollowUpDate;

    if (
      Object.prototype.hasOwnProperty.call(
        body,
        "nextFollowUpDate"
      )
    ) {
      if (
        body.nextFollowUpDate !==
          null &&
        body.nextFollowUpDate !==
          ""
      ) {
        const parsedNextDate =
          parseDate(
            body.nextFollowUpDate
          );

        if (!parsedNextDate) {
          return NextResponse.json(
            {
              success: false,
              message:
                "Please enter a valid next follow-up date.",
            },
            {
              status: 400,
            }
          );
        }

        nextFollowUpDate =
          parsedNextDate;
      } else {
        nextFollowUpDate =
          null;
      }
    }

    const now =
      new Date();

    let convertedAt =
      existing.convertedAt;

    let closedAt =
      existing.closedAt;

    if (
      validStatus ===
      "CONVERTED"
    ) {
      convertedAt =
        existing.convertedAt ||
        now;

      closedAt =
        existing.closedAt ||
        now;

      nextFollowUpDate =
        null;
    }

    if (
      validStatus ===
        "LOST" ||
      validStatus ===
        "CLOSED"
    ) {
      convertedAt =
        null;

      closedAt =
        existing.closedAt ||
        now;

      nextFollowUpDate =
        null;
    }

    if (
      validStatus ===
        "NEW" ||
      validStatus ===
        "FOLLOW_UP"
    ) {
      convertedAt =
        null;

      closedAt =
        null;
    }

    const enquiry =
      await prisma.enquiry.update({
        where: {
          id:
            existing.id,
        },

        data: {
          businessType:
            validBusinessType,

          businessCategory:
            validBusinessCategory,

          requirement,

          remarks,

          status:
            validStatus,

          enquiryDate,

          nextFollowUpDate,

          convertedAt,

          closedAt,
        },

        include: {
          customer: {
            select:
              customerSelect,
          },

          followUps: {
            select:
              enquiryFollowUpSelect,

            orderBy: {
              createdAt:
                "desc",
            },
          },
        },
      });

    return NextResponse.json(
      {
        success: true,

        message:
          validStatus ===
          "CONVERTED"
            ? "Converted enquiry updated successfully."
            : "Enquiry updated successfully.",

        enquiry,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "UPDATE ENQUIRY ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to update enquiry.",
      },
      {
        status: 500,
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* DELETE ENQUIRY                                                             */
/* -------------------------------------------------------------------------- */

export async function DELETE(
  request: NextRequest
) {
  try {
    const { searchParams } =
      new URL(request.url);

    let id =
      searchParams
        .get("id")
        ?.trim() || "";

    let userId =
      searchParams
        .get("userId")
        ?.trim() || "";

    if (!id || !userId) {
      const body =
        await request
          .json()
          .catch(() => ({}));

      if (!id && body?.id) {
        id = String(
          body.id
        ).trim();
      }

      if (
        !userId &&
        body?.userId
      ) {
        userId = String(
          body.userId
        ).trim();
      }
    }

    if (!id || !userId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Enquiry ID and User ID are required.",
        },
        {
          status: 400,
        }
      );
    }

    const session =
      getSessionFromRequest(
        request
      );

    if (
      session?.userId &&
      session.userId !== userId
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "You do not have permission to delete this enquiry.",
        },
        {
          status: 403,
        }
      );
    }

    const userCheck =
      await validateUser(
        userId
      );

    if (!userCheck.ok) {
      return userCheck.response;
    }

    const activeStaff = await getActiveStaffFromRequest(request, userId);

    const existing =
      await prisma.enquiry.findFirst({
        where: {
          id,
          userId,
          isActive: true,
          ...(activeStaff ? staffEnquiryScope(activeStaff.id) : {}),
        },
        select: {
          id: true,
        },
      });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Enquiry not found.",
        },
        {
          status: 404,
        }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        await tx.followUp.deleteMany({
          where: {
            enquiryId:
              existing.id,
          },
        });

        await tx.enquiry.delete({
          where: {
            id: existing.id,
          },
        });
      }
    );

    return NextResponse.json(
      {
        success: true,
        message:
          "Enquiry deleted successfully.",
        deletedId:
          existing.id,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "DELETE ENQUIRY ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to delete enquiry.",
      },
      {
        status: 500,
      }
    );
  }
}