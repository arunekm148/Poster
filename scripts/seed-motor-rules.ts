import prisma from "../src/lib/prisma";

async function main() {
  console.log("Seeding baseline PSU Motor Rate Rules and Commission Rules...");

  const existingRates = await prisma.motorRateRule.count();
  const existingCommissions = await prisma.motorCommissionRule.count();

  console.log(`Current: ${existingRates} rate rules, ${existingCommissions} commission rules.`);

  const effectiveFrom = new Date("2024-01-01T00:00:00Z");

  const insurers = [
    { key: "UIIC", name: "United India Insurance", stdDtd: 70, offMax: 75, roMax: 80, odComm: 15, tpComm: 2.5 },
    { key: "NIA", name: "New India Assurance", stdDtd: 75, offMax: 80, roMax: 85, odComm: 15, tpComm: 2.5 },
    { key: "NIC", name: "National Insurance", stdDtd: 65, offMax: 70, roMax: 75, odComm: 15, tpComm: 2.5 },
    { key: "OICL", name: "Oriental Insurance", stdDtd: 70, offMax: 75, roMax: 80, odComm: 15, tpComm: 2.5 },
  ];

  const vehicleClasses = ["PRIVATE_CAR", "TWO_WHEELER"];

  for (const ins of insurers) {
    for (const vType of vehicleClasses) {
      // Create baseline Rate Rule
      const existingRate = await prisma.motorRateRule.findFirst({
        where: {
          insurerKey: ins.key,
          vehicleType: vType,
          status: "ACTIVE",
          isActive: true,
        },
      });

      if (!existingRate) {
        await prisma.motorRateRule.create({
          data: {
            insurerKey: ins.key,
            insurerName: ins.name,
            vehicleType: vType,
            standardDtd: ins.stdDtd,
            officeMaxDtd: ins.offMax,
            roMaxDtd: ins.roMax,
            paPremium: 275,
            llPaidDriverPremium: 50,
            tpCommission: ins.tpComm,
            odCommission: ins.odComm,
            tdsPercent: 5.0,
            status: "ACTIVE",
            isActive: true,
            effectiveFrom,
            sourceRef: `${ins.key} Standard Motor Grid 2024-25`,
            notes: `Baseline standard rate rule for ${ins.name} (${vType})`,
          },
        });
        console.log(`+ Created Rate Rule: ${ins.key} - ${vType}`);
      }

      // Create baseline Commission Rules for DIRECT_AGENT and PORTAL_AGENT
      for (const channel of ["DIRECT_AGENT", "PORTAL_AGENT"]) {
        for (const policyType of ["PACKAGE", "TP_ONLY", "OD_ONLY"]) {
          const existingComm = await prisma.motorCommissionRule.findFirst({
            where: {
              insurerKey: ins.key,
              channel,
              vehicleType: vType,
              policyType,
              status: "VERIFIED",
              isActive: true,
            },
          });

          if (!existingComm) {
            await prisma.motorCommissionRule.create({
              data: {
                insurerKey: ins.key,
                insurerName: ins.name,
                channel,
                vehicleType: vType,
                policyType,
                tpCommission: ins.tpComm,
                odCommission: channel === "DIRECT_AGENT" ? ins.odComm : ins.odComm - 2,
                addonCommission: channel === "DIRECT_AGENT" ? ins.odComm : ins.odComm - 2,
                paCommission: ins.odComm,
                rewardPercent: channel === "DIRECT_AGENT" ? 1.0 : 0.5,
                tdsPercent: 5.0,
                status: "VERIFIED",
                isActive: true,
                priority: 100,
                effectiveFrom,
                sourceRef: `${ins.key} Circular 2024-25`,
                notes: `Standard commission rule for ${ins.name} ${channel} ${policyType}`,
              },
            });
            console.log(`+ Created Commission Rule: ${ins.key} - ${channel} - ${vType} - ${policyType}`);
          }
        }
      }
    }
  }

  const finalRates = await prisma.motorRateRule.count();
  const finalCommissions = await prisma.motorCommissionRule.count();
  console.log(`Finished: ${finalRates} rate rules, ${finalCommissions} commission rules now in DB.`);
}

main()
  .catch((e) => {
    console.error("Error seeding motor rules:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
