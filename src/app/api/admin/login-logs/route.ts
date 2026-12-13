import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/session";
import { getIstDateKey, getIstDayBounds } from "@/lib/ist-date";

const ADMIN_ROLES = new Set([
  "ADMIN",
  "MASTER_ADMIN",
  "MASTERADMIN",
  "SUPER_ADMIN",
  "SUPERADMIN",
]);

function normalizeAdminRole(role?: string | null) {
  return String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

async function verifyAdminAccess(request: NextRequest, queryAdminId: string) {
  const session = getSessionFromRequest(request);
  const candidateId =
    (session && ADMIN_ROLES.has(normalizeAdminRole(session.role))
      ? session.userId
      : "") || queryAdminId;

  if (!candidateId) return null;

  const admin = await prisma.user.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      name: true,
      role: true,
      isActive: true,
    },
  });

  if (!admin || !admin.isActive || !ADMIN_ROLES.has(normalizeAdminRole(admin.role))) {
    return null;
  }

  return admin;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const adminId = String(searchParams.get("adminId") || "").trim();

    const admin = await verifyAdminAccess(request, adminId);
    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: "Admin authorization failed.",
        },
        { status: 403 }
      );
    }

    const todayKey = getIstDateKey();
    const rawDate = String(searchParams.get("date") || todayKey).trim();
    const selectedDate =
      rawDate.toUpperCase() === "ALL"
        ? "ALL"
        : /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : todayKey;

    const category = String(searchParams.get("category") || "ALL")
      .trim()
      .toUpperCase();
    const search = String(searchParams.get("search") || "").trim();
    const requestedLimit = Number(searchParams.get("limit") || 300);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 10), 1000)
      : 300;

    const [agentActiveGroups, staffActiveGroups] = await Promise.all([
      prisma.user.groupBy({
        by: ["isActive"],
        where: { role: "AGENT" },
        _count: { _all: true },
      }),
      prisma.staff.groupBy({
        by: ["isActive"],
        _count: { _all: true },
      }),
    ]);

    const activeRegisteredCentreAdmins =
      agentActiveGroups.find((g) => g.isActive)?._count._all || 0;
    const totalRegisteredCentreAdmins = agentActiveGroups.reduce(
      (sum, g) => sum + g._count._all,
      0
    );
    const activeRegisteredStaff =
      staffActiveGroups.find((g) => g.isActive)?._count._all || 0;
    const totalRegisteredStaff = staffActiveGroups.reduce(
      (sum, g) => sum + g._count._all,
      0
    );

    const dateBounds =
      selectedDate === "ALL" ? null : getIstDayBounds(selectedDate);

    const periodWhere = dateBounds
      ? {
          loginAt: {
            gte: dateBounds.start,
            lte: dateBounds.end,
          },
        }
      : {};

    const entryCreatedWhere = dateBounds
      ? {
          createdAt: {
            gte: dateBounds.start,
            lte: dateBounds.end,
          },
        }
      : {};

    const searchWhere = search
      ? {
          OR: [
            { userName: { contains: search, mode: "insensitive" as const } },
            { userPhone: { contains: search } },
            { centreName: { contains: search, mode: "insensitive" as const } },
            { officeName: { contains: search, mode: "insensitive" as const } },
            { staffCode: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};

    const categoryWhere =
      category === "CENTRE_ADMIN" ||
      category === "STAFF" ||
      category === "MASTER_ADMIN"
        ? { loginCategory: category }
        : {};

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      periodAllRows,
      loginCategoryGroups,
      distinctStaffAll,
      distinctCentreAdminsAll,
      recentRowsForBreakdown,
      filteredLogs,
      allCentres,
      customerEntryGroups,
      policyEntryGroups,
      enquiryEntryGroups,
      followUpEntryGroups,
      subAgentEntryGroups,
      activityEntryGroups,
    ] = await Promise.all([
      prisma.loginHistory.findMany({
        where: periodWhere,
        select: {
          loginCategory: true,
          userId: true,
          staffId: true,
          centreName: true,
          loginAt: true,
        },
      }),
      prisma.loginHistory.groupBy({
        by: ["loginCategory"],
        _count: { _all: true },
      }),
      prisma.loginHistory.findMany({
        where: { loginCategory: "STAFF", staffId: { not: null } },
        distinct: ["staffId"],
        select: { staffId: true },
      }),
      prisma.loginHistory.findMany({
        where: { loginCategory: "CENTRE_ADMIN", userId: { not: null } },
        distinct: ["userId"],
        select: { userId: true },
      }),
      prisma.loginHistory.findMany({
        where: { loginAt: { gte: thirtyDaysAgo } },
        select: {
          loginCategory: true,
          userId: true,
          staffId: true,
          loginAt: true,
        },
        orderBy: { loginAt: "desc" },
      }),
      prisma.loginHistory.findMany({
        where: {
          ...periodWhere,
          ...categoryWhere,
          ...searchWhere,
        },
        orderBy: { loginAt: "desc" },
        take: limit,
        select: {
          id: true,
          userId: true,
          staffId: true,
          accountType: true,
          loginCategory: true,
          role: true,
          userName: true,
          userPhone: true,
          centreName: true,
          officeName: true,
          staffCode: true,
          ipAddress: true,
          userAgent: true,
          loginAt: true,
        },
      }),
      prisma.user.findMany({
        where: {
          role: "AGENT",
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          phone: true,
          district: true,
          state: true,
          isActive: true,
          _count: {
            select: {
              customers: true,
              policies: true,
              enquiries: true,
              followUps: true,
              subAgents: true,
              staffs: true,
              dailyActivities: true,
            },
          },
        },
      }),
      prisma.customer.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
      prisma.policy.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
      prisma.enquiry.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
      prisma.followUp.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
      prisma.subAgent.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
      prisma.dailyActivity.groupBy({
        by: ["userId"],
        where: entryCreatedWhere,
        _count: { _all: true },
      }),
    ]);

    const allStaffCount =
      loginCategoryGroups.find((g) => g.loginCategory === "STAFF")?._count._all || 0;
    const allCentreAdminCount =
      loginCategoryGroups.find((g) => g.loginCategory === "CENTRE_ADMIN")?._count
        ._all || 0;
    const allMasterAdminCount =
      loginCategoryGroups.find((g) => g.loginCategory === "MASTER_ADMIN")?._count
        ._all || 0;
    const allTotalCount = allStaffCount + allCentreAdminCount + allMasterAdminCount;

    let periodStaffCount = 0;
    let periodCentreAdminCount = 0;
    let periodMasterAdminCount = 0;
    const periodUniqueStaff = new Set<string>();
    const periodUniqueCentres = new Set<string>();

    const centreMap = new Map<
      string,
      {
        centreKey: string;
        userId: string | null;
        centreName: string;
        phone: string;
        location: string;
        isActive: boolean;
        registeredStaffCount: number;
        centreAdminLogins: number;
        staffLogins: number;
        fullCount: number;
        customersCount: number;
        policiesCount: number;
        enquiriesCount: number;
        followUpsCount: number;
        subAgentsCount: number;
        activitiesCount: number;
        totalDataEntries: number;
        allTimeCustomers: number;
        allTimePolicies: number;
        allTimeEnquiries: number;
        allTimeFollowUps: number;
        allTimeSubAgents: number;
        allTimeActivities: number;
        allTimeTotalDataEntries: number;
        lastLoginAt: string | null;
      }
    >();

    const toCountMap = (rows: Array<{ userId: string; _count: { _all: number } }>) => {
      const m = new Map<string, number>();
      for (const r of rows) m.set(r.userId, r._count._all);
      return m;
    };

    const custMap = toCountMap(customerEntryGroups);
    const polMap = toCountMap(policyEntryGroups);
    const enqMap = toCountMap(enquiryEntryGroups);
    const fuMap = toCountMap(followUpEntryGroups);
    const saMap = toCountMap(subAgentEntryGroups);
    const actMap = toCountMap(activityEntryGroups);

    let dailyTotalDataEntries = 0;
    let fullTotalDataEntries = 0;
    let dailyTotalPolicies = 0;
    let fullTotalPolicies = 0;

    for (const c of allCentres) {
      const customersCount = custMap.get(c.id) || 0;
      const policiesCount = polMap.get(c.id) || 0;
      const enquiriesCount = enqMap.get(c.id) || 0;
      const followUpsCount = fuMap.get(c.id) || 0;
      const subAgentsCount = saMap.get(c.id) || 0;
      const activitiesCount = actMap.get(c.id) || 0;
      const totalDataEntries =
        customersCount +
        policiesCount +
        enquiriesCount +
        followUpsCount +
        subAgentsCount +
        activitiesCount;

      const allTimeTotalDataEntries =
        c._count.customers +
        c._count.policies +
        c._count.enquiries +
        c._count.followUps +
        c._count.subAgents +
        c._count.dailyActivities;

      dailyTotalDataEntries += totalDataEntries;
      fullTotalDataEntries += allTimeTotalDataEntries;
      dailyTotalPolicies += policiesCount;
      fullTotalPolicies += c._count.policies;

      centreMap.set(c.id, {
        centreKey: c.id,
        userId: c.id,
        centreName: c.name,
        phone: c.phone,
        location: [c.district, c.state].filter(Boolean).join(", "),
        isActive: c.isActive,
        registeredStaffCount: c._count.staffs,
        centreAdminLogins: 0,
        staffLogins: 0,
        fullCount: 0,
        customersCount,
        policiesCount,
        enquiriesCount,
        followUpsCount,
        subAgentsCount,
        activitiesCount,
        totalDataEntries,
        allTimeCustomers: c._count.customers,
        allTimePolicies: c._count.policies,
        allTimeEnquiries: c._count.enquiries,
        allTimeFollowUps: c._count.followUps,
        allTimeSubAgents: c._count.subAgents,
        allTimeActivities: c._count.dailyActivities,
        allTimeTotalDataEntries,
        lastLoginAt: null,
      });
    }

    for (const row of periodAllRows) {
      if (row.loginCategory === "STAFF") {
        periodStaffCount++;
        if (row.staffId) periodUniqueStaff.add(row.staffId);
      } else if (row.loginCategory === "CENTRE_ADMIN") {
        periodCentreAdminCount++;
        if (row.userId) periodUniqueCentres.add(row.userId);
      } else if (row.loginCategory === "MASTER_ADMIN") {
        periodMasterAdminCount++;
      }

      if (row.loginCategory === "CENTRE_ADMIN" || row.loginCategory === "STAFF") {
        const key = row.userId || row.centreName || "unknown";
        const existing = centreMap.get(key);
        if (!existing) {
          if (search) continue;
          centreMap.set(key, {
            centreKey: key,
            userId: row.userId,
            centreName: row.centreName || "Unnamed Centre",
            phone: "-",
            location: "",
            isActive: true,
            registeredStaffCount: 0,
            centreAdminLogins: row.loginCategory === "CENTRE_ADMIN" ? 1 : 0,
            staffLogins: row.loginCategory === "STAFF" ? 1 : 0,
            fullCount: 1,
            customersCount: 0,
            policiesCount: 0,
            enquiriesCount: 0,
            followUpsCount: 0,
            subAgentsCount: 0,
            activitiesCount: 0,
            totalDataEntries: 0,
            allTimeCustomers: 0,
            allTimePolicies: 0,
            allTimeEnquiries: 0,
            allTimeFollowUps: 0,
            allTimeSubAgents: 0,
            allTimeActivities: 0,
            allTimeTotalDataEntries: 0,
            lastLoginAt: row.loginAt.toISOString(),
          });
          continue;
        }

        if (row.loginCategory === "CENTRE_ADMIN") {
          existing.centreAdminLogins++;
        } else {
          existing.staffLogins++;
        }
        existing.fullCount++;

        if (!existing.lastLoginAt || row.loginAt.toISOString() > existing.lastLoginAt) {
          existing.lastLoginAt = row.loginAt.toISOString();
        }
      }
    }

    const dailyMap = new Map<
      string,
      {
        date: string;
        staffCount: number;
        centreAdminCount: number;
        masterAdminCount: number;
        fullCount: number;
        staffIds: Set<string>;
        centreIds: Set<string>;
      }
    >();

    for (const row of recentRowsForBreakdown) {
      const dateKey = getIstDateKey(row.loginAt);
      const bucket = dailyMap.get(dateKey) || {
        date: dateKey,
        staffCount: 0,
        centreAdminCount: 0,
        masterAdminCount: 0,
        fullCount: 0,
        staffIds: new Set<string>(),
        centreIds: new Set<string>(),
      };

      if (row.loginCategory === "STAFF") {
        bucket.staffCount++;
        if (row.staffId) bucket.staffIds.add(row.staffId);
      } else if (row.loginCategory === "CENTRE_ADMIN") {
        bucket.centreAdminCount++;
        if (row.userId) bucket.centreIds.add(row.userId);
      } else {
        bucket.masterAdminCount++;
      }
      bucket.fullCount++;
      dailyMap.set(dateKey, bucket);
    }

    const dailyBreakdown = Array.from(dailyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({
        date: item.date,
        staffCount: item.staffCount,
        uniqueStaff: item.staffIds.size,
        centreAdminCount: item.centreAdminCount,
        uniqueCentres: item.centreIds.size,
        masterAdminCount: item.masterAdminCount,
        fullCount: item.fullCount,
      }));

    const normalizedSearch = search.trim().toLowerCase();

    const centreSummary = Array.from(centreMap.values())
      .filter((c) => {
        if (!normalizedSearch) return true;
        return [c.centreName, c.phone, c.location].some((val) =>
          String(val || "").toLowerCase().includes(normalizedSearch)
        );
      })
      .sort((a, b) => {
        if (b.allTimePolicies !== a.allTimePolicies) {
          return b.allTimePolicies - a.allTimePolicies;
        }
        if (b.totalDataEntries !== a.totalDataEntries) {
          return b.totalDataEntries - a.totalDataEntries;
        }
        if (b.fullCount !== a.fullCount) {
          return b.fullCount - a.fullCount;
        }
        return b.allTimeTotalDataEntries - a.allTimeTotalDataEntries;
      });

    const enrichedLogs = filteredLogs.map((row) => {
      const centreInfo = row.userId ? centreMap.get(row.userId) : undefined;
      return {
        ...row,
        centreTotalPolicies: centreInfo ? centreInfo.allTimePolicies : 0,
        centrePeriodPolicies: centreInfo ? centreInfo.policiesCount : 0,
        centreTotalDataEntries: centreInfo ? centreInfo.allTimeTotalDataEntries : 0,
      };
    });

    return NextResponse.json(
      {
        success: true,
        todayDateKey: todayKey,
        selectedDate,
        summary: {
          dailyStaffLoginCount: periodStaffCount,
          dailyUniqueStaffCount: periodUniqueStaff.size,
          dailyCentreAdminLoginCount: periodCentreAdminCount,
          dailyUniqueCentreAdminCount: periodUniqueCentres.size,
          dailyMasterAdminLoginCount: periodMasterAdminCount,
          dailyFullLoginCount:
            periodStaffCount + periodCentreAdminCount + periodMasterAdminCount,

          fullStaffLoginCount: allStaffCount,
          fullUniqueStaffCount: distinctStaffAll.length,
          fullCentreAdminLoginCount: allCentreAdminCount,
          fullUniqueCentreAdminCount: distinctCentreAdminsAll.length,
          fullMasterAdminLoginCount: allMasterAdminCount,
          fullTotalLoginCount: allTotalCount,

          dailyTotalDataEntries,
          fullTotalDataEntries,
          dailyTotalPolicies,
          fullTotalPolicies,

          totalRegisteredCentreAdmins,
          activeRegisteredCentreAdmins,
          totalRegisteredStaff,
          activeRegisteredStaff,
        },
        dailyBreakdown,
        centreSummary,
        logs: enrichedLogs,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET ADMIN LOGIN LOGS ERROR:", error);

    const message =
      error instanceof Error ? error.message : "Unable to load user daily login logs.";

    return NextResponse.json(
      {
        success: false,
        message,
        logs: [],
        dailyBreakdown: [],
        centreSummary: [],
      },
      { status: 500 }
    );
  }
}
