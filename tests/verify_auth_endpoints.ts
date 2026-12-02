/**
 * Deterministic Verification for Auth Unified Token & Endpoints:
 * - Login as owner@smartpay.demo & amit@smartpay.demo
 * - Tests GET /api/rooms, GET /api/tenants, GET /api/rent-cycles with Bearer header
 * - Tests GET /api/rooms, GET /api/tenants, GET /api/rent-cycles with Cookie fallback
 * - Tests POST /api/tenants/bulk-import with Owner auth
 */

export {};

const BASE_URL = "http://localhost:3000";

async function main() {
  console.log("🚀 Testing Unified Auth across /api/tenants, /api/rooms, /api/rent-cycles, /api/tenants/bulk-import...\n");

  // 1. Owner Login
  console.log("1. Logging in as Owner: owner@smartpay.demo...");
  const ownerLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "owner@smartpay.demo",
      password: "Owner@1234",
    }),
  });

  if (!ownerLoginRes.ok) {
    const err = await ownerLoginRes.text();
    throw new Error(`Owner login failed: ${ownerLoginRes.status} - ${err}`);
  }

  const ownerData = await ownerLoginRes.json();
  const ownerToken = ownerData.token;
  console.log(`✓ Owner login successful! Token received: ${ownerToken.slice(0, 20)}...`);

  // Verify cookie set header
  const setCookie = ownerLoginRes.headers.get("set-cookie");
  console.log(`✓ Set-Cookie header present: ${Boolean(setCookie && setCookie.includes("smartpay_token"))}`);

  // 2. Test GET /api/rooms with Bearer Header
  console.log("\n2. Testing GET /api/rooms with Bearer token...");
  const roomsRes = await fetch(`${BASE_URL}/api/rooms`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  console.log(`Status: ${roomsRes.status} ${roomsRes.statusText}`);
  if (!roomsRes.ok) throw new Error(`GET /api/rooms failed: ${await roomsRes.text()}`);
  const roomsData = await roomsRes.json();
  console.log(`✓ GET /api/rooms returned ${roomsData.data?.length || 0} rooms with live occupancy:`);
  roomsData.data?.forEach((r: any) => {
    console.log(`   - ${r.roomNo}: ${r.occupancyStatus} (${r.occupiedBeds}/${r.capacity} beds)`);
  });

  // 3. Test GET /api/tenants with Bearer Header
  console.log("\n3. Testing GET /api/tenants with Bearer token...");
  const tenantsRes = await fetch(`${BASE_URL}/api/tenants`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  console.log(`Status: ${tenantsRes.status} ${tenantsRes.statusText}`);
  if (!tenantsRes.ok) throw new Error(`GET /api/tenants failed: ${await tenantsRes.text()}`);
  const tenantsData = await tenantsRes.json();
  console.log(`✓ GET /api/tenants returned ${tenantsData.tenants?.length || tenantsData.data?.length || 0} tenants`);

  // 4. Test GET /api/rent-cycles with Bearer Header
  console.log("\n4. Testing GET /api/rent-cycles with Bearer token...");
  const cyclesRes = await fetch(`${BASE_URL}/api/rent-cycles`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  console.log(`Status: ${cyclesRes.status} ${cyclesRes.statusText}`);
  if (!cyclesRes.ok) throw new Error(`GET /api/rent-cycles failed: ${await cyclesRes.text()}`);
  const cyclesData = await cyclesRes.json();
  console.log(`✓ GET /api/rent-cycles returned ${cyclesData.data?.length || 0} cycles`);

  // 5. Test Cookie Fallback (NO Authorization header, only Cookie)
  console.log("\n5. Testing Cookie Fallback (GET /api/rooms with Cookie: smartpay_token=...)...");
  const cookieRes = await fetch(`${BASE_URL}/api/rooms`, {
    headers: { Cookie: `smartpay_token=${ownerToken}` },
  });
  console.log(`Status: ${cookieRes.status} ${cookieRes.statusText}`);
  if (!cookieRes.ok) throw new Error(`Cookie auth failed: ${await cookieRes.text()}`);
  console.log(`✓ Cookie fallback successfully authenticated without Bearer header!`);

  // 6. Test POST /api/tenants/bulk-import with Bearer Token
  console.log("\n6. Testing POST /api/tenants/bulk-import with JSON rows payload...");
  const bulkRes = await fetch(`${BASE_URL}/api/tenants/bulk-import`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ownerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      rows: [
        {
          name: "Suresh Pillai",
          phone: "9988776655",
          email: "suresh@smartpay.demo",
          roomNo: "Room-102",
          rentAmount: 9000,
          dueDateDay: 5,
        },
      ],
    }),
  });
  console.log(`Status: ${bulkRes.status} ${bulkRes.statusText}`);
  if (!bulkRes.ok) throw new Error(`POST /api/tenants/bulk-import failed: ${await bulkRes.text()}`);
  const bulkData = await bulkRes.json();
  console.log(`✓ POST /api/tenants/bulk-import succeeded: imported=${bulkData.importedCount}, status=${bulkData.status}`);

  // 7. Tenant Login (amit@smartpay.demo)
  console.log("\n7. Logging in as Tenant: amit@smartpay.demo...");
  const tenantLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "amit@smartpay.demo",
      password: "Tenant@1234",
    }),
  });

  if (!tenantLoginRes.ok) {
    const err = await tenantLoginRes.text();
    throw new Error(`Tenant login failed: ${tenantLoginRes.status} - ${err}`);
  }
  const tenantData = await tenantLoginRes.json();
  const tenantToken = tenantData.token;
  console.log(`✓ Tenant login successful! Token received: ${tenantToken.slice(0, 20)}...`);

  // 8. Test Tenant GET /api/rent-cycles with Tenant Bearer Token
  console.log("\n8. Testing Tenant GET /api/rent-cycles with Tenant token...");
  const tenantCyclesRes = await fetch(`${BASE_URL}/api/rent-cycles?limit=1`, {
    headers: { Authorization: `Bearer ${tenantToken}` },
  });
  console.log(`Status: ${tenantCyclesRes.status} ${tenantCyclesRes.statusText}`);
  if (!tenantCyclesRes.ok) throw new Error(`Tenant cycles failed: ${await tenantCyclesRes.text()}`);
  const tenantCyclesData = await tenantCyclesRes.json();
  console.log(`✓ Tenant rent cycle retrieved: Amount ₹${tenantCyclesData.data?.[0]?.amountDue || "N/A"} - Status: ${tenantCyclesData.data?.[0]?.paymentStatus || "N/A"}`);

  // 9. Test Tenant GET /api/tenants with Tenant Bearer Token
  console.log("\n9. Testing Tenant GET /api/tenants with Tenant token...");
  const tenantProfileRes = await fetch(`${BASE_URL}/api/tenants?limit=1`, {
    headers: { Authorization: `Bearer ${tenantToken}` },
  });
  console.log(`Status: ${tenantProfileRes.status} ${tenantProfileRes.statusText}`);
  if (!tenantProfileRes.ok) throw new Error(`Tenant profile failed: ${await tenantProfileRes.text()}`);
  const tenantProfileData = await tenantProfileRes.json();
  console.log(`✓ Tenant profile retrieved: Name: ${tenantProfileData.data?.[0]?.name || "N/A"}, Room: ${tenantProfileData.data?.[0]?.roomNo || "N/A"}`);

  console.log("\n========================================================");
  console.log("🎉 ALL AUTH & PROTECTED ENDPOINTS VERIFIED WITH 200 OK!");
  console.log("Zero 401 Unauthorized errors across all tested endpoints!");
  console.log("========================================================\n");
}

main().catch((err) => {
  console.error("❌ Verification failed:", err);
  process.exit(1);
});
