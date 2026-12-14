import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/session";
import {
  BUILTIN_BUSINESS_OPTIONS,
  ensureMarketingCategorySchema,
} from "@/lib/marketingCategories";

const BUILTIN_LABELS_LOWER = new Set(
  BUILTIN_BUSINESS_OPTIONS.flatMap((opt) => [
    opt.value.toLowerCase(),
    opt.label.toLowerCase(),
  ])
);

function cleanString(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export async function GET(request: NextRequest) {
  try {
    await ensureMarketingCategorySchema();

    const session = getSessionFromRequest(request);
    const { searchParams } = new URL(request.url);
    const queryUserId = cleanString(searchParams.get("userId"));
    const userId = session?.userId || queryUserId;

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User ID is required." },
        { status: 400 }
      );
    }

    if (session && queryUserId && queryUserId !== session.userId) {
      return NextResponse.json(
        { success: false, message: "Forbidden." },
        { status: 403 }
      );
    }

    const categories = await prisma.marketingCategory.findMany({
      where: {
        userId,
        isActive: true,
      },
      orderBy: [{ name: "asc" }],
      select: {
        id: true,
        name: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { success: true, categories },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET MARKETING CATEGORIES ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to load marketing categories." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureMarketingCategorySchema();

    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Please login again." },
        { status: 401 }
      );
    }

    if (session.accountType === "STAFF") {
      return NextResponse.json(
        {
          success: false,
          message: "Only the Agent account can add new marketing categories.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedUserId = cleanString(body.userId);
    const userId = session.userId;

    if (requestedUserId && requestedUserId !== userId) {
      return NextResponse.json(
        { success: false, message: "Forbidden." },
        { status: 403 }
      );
    }

    const name = cleanString(body.name);
    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        {
          success: false,
          message: "Category name must be between 2 and 60 characters.",
        },
        { status: 400 }
      );
    }

    if (BUILTIN_LABELS_LOWER.has(name.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          message: `"${name}" is already in the default list.`,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.marketingCategory.findFirst({
      where: {
        userId,
        name: { equals: name, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        isActive: true,
      },
    });

    if (existing) {
      if (existing.isActive) {
        return NextResponse.json(
          {
            success: true,
            category: { id: existing.id, name: existing.name },
            message: `Category "${existing.name}" already exists and was selected.`,
          },
          { status: 200 }
        );
      }

      const reactivated = await prisma.marketingCategory.update({
        where: { id: existing.id },
        data: { isActive: true, name },
        select: { id: true, name: true },
      });

      return NextResponse.json(
        {
          success: true,
          category: reactivated,
          message: `Category "${reactivated.name}" added.`,
        },
        { status: 201 }
      );
    }

    const category = await prisma.marketingCategory.create({
      data: {
        userId,
        name,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        category,
        message: `Category "${category.name}" added to list.`,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE MARKETING CATEGORY ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to create marketing category." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await ensureMarketingCategorySchema();

    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Please login again." },
        { status: 401 }
      );
    }

    if (session.accountType === "STAFF") {
      return NextResponse.json(
        {
          success: false,
          message: "Only the Agent account can remove marketing categories.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = cleanString(searchParams.get("id"));
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Category ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.marketingCategory.findFirst({
      where: { id, userId: session.userId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Category not found." },
        { status: 404 }
      );
    }

    await prisma.marketingCategory.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    return NextResponse.json(
      { success: true, message: "Category removed." },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE MARKETING CATEGORY ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to remove marketing category." },
      { status: 500 }
    );
  }
}
