import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";

import {
  createSessionToken,
  setSessionCookie,
} from "@/lib/session";

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function cleanPhone(value: unknown) {
  return String(value || "")
    .replace(/\D/g, "")
    .trim();
}

function extractRequestMeta(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for") || "";
  const realIp = request.headers.get("x-real-ip") || "";
  const ipAddress =
    forwardedFor.split(",")[0]?.trim() ||
    realIp.trim() ||
    null;

  const rawUserAgent = request.headers.get("user-agent") || "";
  const userAgent = rawUserAgent.trim().slice(0, 500) || null;

  return { ipAddress, userAgent };
}

async function recordLoginHistory(input: {
  userId: string | null;
  staffId?: string | null;
  accountType: "USER" | "STAFF";
  loginCategory: "CENTRE_ADMIN" | "MASTER_ADMIN" | "STAFF";
  role: string;
  userName: string;
  userPhone: string;
  centreName?: string | null;
  officeName?: string | null;
  staffCode?: string | null;
  request: Request;
}) {
  try {
    const { ipAddress, userAgent } = extractRequestMeta(input.request);

    await prisma.loginHistory.create({
      data: {
        userId: input.userId,
        staffId: input.staffId || null,
        accountType: input.accountType,
        loginCategory: input.loginCategory,
        role: input.role,
        userName: input.userName,
        userPhone: input.userPhone,
        centreName: input.centreName || null,
        officeName: input.officeName || null,
        staffCode: input.staffCode || null,
        ipAddress,
        userAgent,
      },
    });
  } catch (err) {
    console.error("RECORD LOGIN HISTORY ERROR:", err);
  }
}

/* -------------------------------------------------------------------------- */
/* LOGIN                                                                      */
/* -------------------------------------------------------------------------- */

export async function POST(request: Request) {
  try {
    /* ---------------------------------------------------------------------- */
    /* READ LOGIN DATA                                                        */
    /* ---------------------------------------------------------------------- */

    const body = await request.json();

    const phone = cleanPhone(body.phone);
    const password = String(body.password || "");

    /* ---------------------------------------------------------------------- */
    /* VALIDATE MOBILE                                                        */
    /* ---------------------------------------------------------------------- */

    if (!phone) {
      return NextResponse.json(
        {
          success: false,
          message: "Mobile number is required",
        },
        {
          status: 400,
        }
      );
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid 10 digit mobile number",
        },
        {
          status: 400,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* VALIDATE PASSWORD                                                      */
    /* ---------------------------------------------------------------------- */

    if (!password) {
      return NextResponse.json(
        {
          success: false,
          message: "Password is required",
        },
        {
          status: 400,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* 1. CHECK MAIN USER                                                     */
    /* AGENT / ADMIN                                                          */
    /* ---------------------------------------------------------------------- */

    const user = await prisma.user.findUnique({
      where: {
        phone,
      },

      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        password: true,
        role: true,
        logoUrl: true,
        state: true,
        district: true,
        isActive: true,
      },
    });

    if (user) {
      /* -------------------------------------------------------------------- */
      /* MAIN USER ACTIVE                                                     */
      /* -------------------------------------------------------------------- */

      if (!user.isActive) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Your account is inactive. Please contact administrator.",
          },
          {
            status: 403,
          }
        );
      }

      /* -------------------------------------------------------------------- */
      /* MAIN USER PASSWORD                                                   */
      /* -------------------------------------------------------------------- */

      const passwordCorrect = await bcrypt.compare(
        password,
        user.password
      );

      if (!passwordCorrect) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid mobile number or password",
          },
          {
            status: 401,
          }
        );
      }

      /* -------------------------------------------------------------------- */
      /* CREATE SECURE USER SESSION                                           */
      /* -------------------------------------------------------------------- */

      const sessionToken = createSessionToken({
        loginId: user.id,
        userId: user.id,
        staffId: null,
        accountType: "USER",
        role: user.role,
        name: user.name,
        phone: user.phone,
      });

      await recordLoginHistory({
        userId: user.id,
        accountType: "USER",
        loginCategory:
          String(user.role || "").toUpperCase() === "ADMIN"
            ? "MASTER_ADMIN"
            : "CENTRE_ADMIN",
        role: user.role,
        userName: user.name,
        userPhone: user.phone,
        centreName: user.name,
        request,
      });

      /* -------------------------------------------------------------------- */
      /* USER RESPONSE                                                        */
      /* -------------------------------------------------------------------- */

      const response = NextResponse.json(
        {
          success: true,
          message: "Login successful",

          accountType: "USER",

          user: {
            id: user.id,

            /*
             * Main Agent/Admin:
             * userId and id are the same.
             */
            userId: user.id,

            staffId: null,

            name: user.name,
            phone: user.phone,
            email: user.email,

            role: user.role,

            accountType: "USER",

            logoUrl: user.logoUrl,

            state: user.state,
            district: user.district,
          },
        },
        {
          status: 200,
        }
      );

      /* -------------------------------------------------------------------- */
      /* SET HTTP-ONLY SESSION COOKIE                                         */
      /* -------------------------------------------------------------------- */

      setSessionCookie(
        response,
        sessionToken
      );

      return response;
    }

    /* ---------------------------------------------------------------------- */
    /* 2. CHECK STAFF ACCOUNT                                                 */
    /* STAFF / SUPERVISOR                                                     */
    /* ---------------------------------------------------------------------- */

    const staff = await prisma.staff.findUnique({
      where: {
        phone,
      },

      select: {
        id: true,
        userId: true,

        staffCode: true,
        name: true,

        phone: true,
        whatsapp: true,
        email: true,

        password: true,

        loginEnabled: true,
        isActive: true,

        staffRole: true,

        designation: true,
        department: true,

        supervisorId: true,

        state: true,
        district: true,

        user: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            isActive: true,
          },
        },

        supervisor: {
          select: {
            id: true,
            staffCode: true,
            name: true,
          },
        },

        office: {
          select: {
            name: true,
          },
        },
      },
    });

    /* ---------------------------------------------------------------------- */
    /* ACCOUNT NOT FOUND                                                      */
    /* ---------------------------------------------------------------------- */

    if (!staff) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid mobile number or password",
        },
        {
          status: 401,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* CHECK OWNER / AGENT                                                    */
    /* ---------------------------------------------------------------------- */

    if (!staff.user.isActive) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The business account linked to this staff login is inactive. Please contact your agent.",
        },
        {
          status: 403,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* STAFF ACTIVE                                                           */
    /* ---------------------------------------------------------------------- */

    if (!staff.isActive) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Your staff account is inactive. Please contact your supervisor or agent.",
        },
        {
          status: 403,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* STAFF LOGIN ENABLED                                                    */
    /* ---------------------------------------------------------------------- */

    if (!staff.loginEnabled) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Login access is disabled for this staff account. Please contact your agent.",
        },
        {
          status: 403,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* STAFF PASSWORD                                                         */
    /* ---------------------------------------------------------------------- */

    const staffPasswordCorrect = await bcrypt.compare(
      password,
      staff.password
    );

    if (!staffPasswordCorrect) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid mobile number or password",
        },
        {
          status: 401,
        }
      );
    }

    /* ---------------------------------------------------------------------- */
    /* CREATE SECURE STAFF SESSION                                            */
    /* ---------------------------------------------------------------------- */

    const sessionToken = createSessionToken({
      loginId: staff.id,

      /*
       * userId = owning Agent / Business ID
       */
      userId: staff.userId,

      /*
       * staffId = logged-in staff identity
       */
      staffId: staff.id,

      accountType: "STAFF",

      role: staff.staffRole,

      name: staff.name,

      phone: staff.phone,
    });

    await recordLoginHistory({
      userId: staff.userId,
      staffId: staff.id,
      accountType: "STAFF",
      loginCategory: "STAFF",
      role: staff.staffRole,
      userName: staff.name,
      userPhone: staff.phone,
      centreName: staff.user.name,
      officeName: staff.office?.name || null,
      staffCode: staff.staffCode,
      request,
    });

    /* ---------------------------------------------------------------------- */
    /* STAFF RESPONSE                                                         */
    /* ---------------------------------------------------------------------- */

    const response = NextResponse.json(
      {
        success: true,

        message:
          staff.staffRole === "SUPERVISOR"
            ? "Supervisor login successful"
            : "Staff login successful",

        accountType: "STAFF",

        user: {
          /*
           * id       = staff identity
           * staffId  = staff identity
           * userId   = owning Agent / Business ID
           */
          id: staff.id,
          staffId: staff.id,
          userId: staff.userId,

          name: staff.name,

          staffCode: staff.staffCode,

          phone: staff.phone,
          whatsapp: staff.whatsapp,
          email: staff.email,

          role: staff.staffRole,

          accountType: "STAFF",

          designation: staff.designation,

          department: staff.department,

          supervisorId: staff.supervisorId,

          supervisor: staff.supervisor
            ? {
                id: staff.supervisor.id,
                staffCode: staff.supervisor.staffCode,
                name: staff.supervisor.name,
              }
            : null,

          state: staff.state,
          district: staff.district,

          /*
           * Owning Agent / Business
           */
          agent: {
            id: staff.user.id,
            name: staff.user.name,
            logoUrl: staff.user.logoUrl,
          },

          logoUrl: staff.user.logoUrl,
        },
      },
      {
        status: 200,
      }
    );

    /* ---------------------------------------------------------------------- */
    /* SET HTTP-ONLY SESSION COOKIE                                           */
    /* ---------------------------------------------------------------------- */

    setSessionCookie(
      response,
      sessionToken
    );

    return response;
  } catch (error) {
    console.error(
      "LOGIN ERROR:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    return NextResponse.json(
      {
        success: false,

        message:
          "Login failed. Please try again.",

        error:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
      },
      {
        status: 500,
      }
    );
  }
}