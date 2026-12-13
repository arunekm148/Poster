import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getIstDateKey,
  getIstDayBounds,
  getIstFinancialYearStart,
  getIstMonthStart,
} from "@/lib/ist-date";

function startOfToday() {
  return getIstDayBounds(getIstDateKey()).start;
}

function startOfMonth() {
  return getIstMonthStart();
}

function startOfFinancialYear() {
  return getIstFinancialYearStart();
}

export async function GET() {
  try {
    const today = startOfToday();
    const month = startOfMonth();
    const financialYear =
      startOfFinancialYear();

    /*
    |--------------------------------------------------------------------------
    | AGENTS
    |--------------------------------------------------------------------------
    */

    const totalAgents =
      await prisma.user.count({
        where: {
          role: "AGENT",
        },
      });

    const activeAgents =
      await prisma.user.count({
        where: {
          role: "AGENT",
          isActive: true,
        },
      });

    /*
    |--------------------------------------------------------------------------
    | MEDIA
    |--------------------------------------------------------------------------
    */

    const totalPosters =
      await prisma.media.count({
        where: {
          isActive: true,
          type: "IMAGE",
        },
      });

    const totalVideos =
      await prisma.media.count({
        where: {
          isActive: true,
          type: "VIDEO",
        },
      });

    /*
    |--------------------------------------------------------------------------
    | DOWNLOAD COUNTS
    |--------------------------------------------------------------------------
    */

    const totalDownloads =
      await prisma.download.count();

    const todayDownloads =
      await prisma.download.count({
        where: {
          createdAt: {
            gte: today,
          },
        },
      });

    const monthDownloads =
      await prisma.download.count({
        where: {
          createdAt: {
            gte: month,
          },
        },
      });

    const fyDownloads =
      await prisma.download.count({
        where: {
          createdAt: {
            gte: financialYear,
          },
        },
      });

    /*
    |--------------------------------------------------------------------------
    | REGISTRATIONS
    |--------------------------------------------------------------------------
    */

    const todayRegistrations =
      await prisma.user.count({
        where: {
          role: "AGENT",

          createdAt: {
            gte: today,
          },
        },
      });

    const monthRegistrations =
      await prisma.user.count({
        where: {
          role: "AGENT",

          createdAt: {
            gte: month,
          },
        },
      });

    const fyRegistrations =
      await prisma.user.count({
        where: {
          role: "AGENT",

          createdAt: {
            gte: financialYear,
          },
        },
      });

    /*
    |--------------------------------------------------------------------------
    | VISITOR + LOGIN ANALYTICS
    |--------------------------------------------------------------------------
    */

    const todayVisitors = 0;
    const monthVisitors = 0;
    const fyVisitors = 0;

    let todayLogins = 0;
    let monthLogins = 0;
    let fyLogins = 0;
    let totalLogins = 0;
    let todayStaffLogins = 0;
    let todayCentreAdminLogins = 0;
    let todayMasterAdminLogins = 0;
    let fullStaffLogins = 0;
    let fullCentreAdminLogins = 0;
    let fullMasterAdminLogins = 0;
    let totalStaffCount = 0;

    try {
      const [
        todayAll,
        monthAll,
        fyAll,
        allTimeAll,
        todayStaff,
        todayCentre,
        todayMaster,
        allStaff,
        allCentre,
        allMaster,
        registeredStaff,
      ] = await Promise.all([
        prisma.loginHistory.count({ where: { loginAt: { gte: today } } }),
        prisma.loginHistory.count({ where: { loginAt: { gte: month } } }),
        prisma.loginHistory.count({ where: { loginAt: { gte: financialYear } } }),
        prisma.loginHistory.count(),
        prisma.loginHistory.count({
          where: { loginAt: { gte: today }, loginCategory: "STAFF" },
        }),
        prisma.loginHistory.count({
          where: { loginAt: { gte: today }, loginCategory: "CENTRE_ADMIN" },
        }),
        prisma.loginHistory.count({
          where: { loginAt: { gte: today }, loginCategory: "MASTER_ADMIN" },
        }),
        prisma.loginHistory.count({ where: { loginCategory: "STAFF" } }),
        prisma.loginHistory.count({ where: { loginCategory: "CENTRE_ADMIN" } }),
        prisma.loginHistory.count({ where: { loginCategory: "MASTER_ADMIN" } }),
        prisma.staff.count(),
      ]);

      todayLogins = todayAll;
      monthLogins = monthAll;
      fyLogins = fyAll;
      totalLogins = allTimeAll;
      todayStaffLogins = todayStaff;
      todayCentreAdminLogins = todayCentre;
      todayMasterAdminLogins = todayMaster;
      fullStaffLogins = allStaff;
      fullCentreAdminLogins = allCentre;
      fullMasterAdminLogins = allMaster;
      totalStaffCount = registeredStaff;
    } catch (loginMetricError) {
      console.error("LOGIN ANALYTICS QUERY WARNING:", loginMetricError);
    }

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return NextResponse.json(
      {
        success: true,

        stats: {
          totalAgents,
          activeAgents,
          totalStaffCount,

          totalPosters,
          totalVideos,

          totalDownloads,

          todayDownloads,
          monthDownloads,
          fyDownloads,

          todayVisitors,
          monthVisitors,
          fyVisitors,

          todayLogins,
          monthLogins,
          fyLogins,
          totalLogins,

          todayStaffLogins,
          todayCentreAdminLogins,
          todayMasterAdminLogins,

          fullStaffLogins,
          fullCentreAdminLogins,
          fullMasterAdminLogins,

          todayRegistrations,
          monthRegistrations,
          fyRegistrations,
        },
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "ADMIN DASHBOARD ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to load admin dashboard.",
      },
      {
        status: 500,
      }
    );
  }
}