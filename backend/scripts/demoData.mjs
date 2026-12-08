/**
 * Feature 24 (US-24.11, FR-005): the demo dataset, seeded by `npm run seed -- --demo`. A believable OC campus for
 * non-technical audiences: real OC areas and nearby places, the project team in demo roles, December trips around the
 * day it runs, and only a few vehicle problems. Seed it on the day of the demo (or the night before).
 *
 * Who to sign in as, and what each one has waiting:
 * - isaiah.fisher@eagles.oc.edu (admin): every area's pending requests, Jacob Miller's driver sign-up, Hannah Lee's
 *   license renewal, and a pending issue report.
 * - j.walraven@eagles.oc.edu (area admin, Athletics): two basketball trips to approve, one waiting for a bus, and
 *   this week's women's game still on ATH-V02, which is in the shop.
 * - lana.n.cutter@eagles.oc.edu (maintenance): ATH-V02's engine misfire (out of service), an oil change coming due on
 *   FAC-T01, and wiper blades to replace on STU-B01.
 * - connor.giese@eagles.oc.edu (requester and driver): last night's ice skating trip to mark returned, and a trip to
 *   a Thunder game waiting for approval.
 * - kathryn.murphy@eagles.oc.edu (requester): one trip of each kind (returned, reserved, pending, waiting for a
 *   vehicle) and a resolved issue report.
 */
import {
  areaAdmin,
  buildHistory,
  destinationsOf,
  driver,
  isoDay,
  notesFrom,
  person,
  place,
  tripMilesFor,
  vehicle,
  withPlates,
} from "./seedKit.mjs";

/* ------------------------------------------------------------------------------------------------------------------ */
/* Areas and people                                                                                                    */
/* ------------------------------------------------------------------------------------------------------------------ */

const AREAS = ["Admissions", "Athletics", "Facilities", "Music", "Spiritual Life", "Student Life"];

/** The project team, each in a different role. Google replaces these names when they sign in. */
export const DEMO_TEAM = [
  { firstName: "Isaiah", lastName: "Fisher", email: "isaiah.fisher@eagles.oc.edu", roles: [{ role: "admin" }] },
  { firstName: "J", lastName: "Walraven", email: "j.walraven@eagles.oc.edu", roles: areaAdmin("Athletics") },
  { firstName: "Lana", lastName: "Cutter", email: "lana.n.cutter@eagles.oc.edu", roles: [{ role: "maintenance" }] },
  { firstName: "Connor", lastName: "Giese", email: "connor.giese@eagles.oc.edu", roles: [], defaultArea: "Student Life" },
  { firstName: "Kathryn", lastName: "Murphy", email: "kathryn.murphy@eagles.oc.edu", roles: [], defaultArea: "Spiritual Life" },
];

const ISAIAH = "isaiah.fisher@eagles.oc.edu";
const J = "j.walraven@eagles.oc.edu";
const LANA = "lana.n.cutter@eagles.oc.edu";
const CONNOR = "connor.giese@eagles.oc.edu";
const KATHRYN = "kathryn.murphy@eagles.oc.edu";

/** Area admins, coaches, and staff who request trips, and a few students who drive. */
const STAFF = [
  person("Marcus", "Bell", areaAdmin("Athletics")),
  person("Tom", "Garrison", [], { defaultArea: "Athletics" }),
  person("Laura", "Simmons", [], { defaultArea: "Athletics" }),
  person("Kendra", "Wallace", [], { defaultArea: "Athletics" }),
  person("Elena", "Ruiz", areaAdmin("Music")),
  person("Beth", "Calloway", [], { defaultArea: "Music" }),
  person("Caleb", "Turner", areaAdmin("Spiritual Life")),
  person("Jasmine", "Ortiz", areaAdmin("Student Life")),
  person("Priya", "Natarajan", areaAdmin("Admissions")),
  person("Megan", "Hart", [], { defaultArea: "Admissions" }),
  person("Wendy", "Okafor", areaAdmin("Facilities")),
  person("Hector", "Alvarez", [{ role: "maintenance" }], { defaultArea: "Facilities" }),
];

const STUDENTS = [person("Noah", "Patel"), person("Grace", "Kim"), person("Hannah", "Lee"), person("Jacob", "Miller")];

/* ------------------------------------------------------------------------------------------------------------------ */
/* Vehicle types, service types, and instructions                                                                      */
/* ------------------------------------------------------------------------------------------------------------------ */

const VEHICLE_TYPES = [
  { name: "Bus", identifier: "VIN", requiresCDL: true },
  { name: "Car", identifier: "VIN", requiresCDL: false },
  { name: "Golf Cart", identifier: "Serial", requiresCDL: false },
  { name: "SUV", identifier: "VIN", requiresCDL: false },
  { name: "Truck", identifier: "VIN", requiresCDL: false },
  { name: "Van", identifier: "VIN", requiresCDL: false },
];

const SERVICE_TYPES = [
  { name: "Oil change", service_frequency_days: 180, service_frequency_miles: 5000 },
  { name: "Tire rotation", service_frequency_days: null, service_frequency_miles: 7500 },
  { name: "Brake inspection", service_frequency_days: 365, service_frequency_miles: 15000 },
  { name: "Annual safety inspection", service_frequency_days: 365, service_frequency_miles: null },
];
const EVERY_SERVICE = SERVICE_TYPES.map(({ name }) => name);
const OIL = ["Oil change", "Tire rotation"];
const INSPECTION = ["Annual safety inspection", "Brake inspection"];

const INSTRUCTIONS = [
  {
    type: "Car",
    area: null,
    content: [
      "Hi {{driver_first_name}},",
      "",
      "Pickup: {{pickup_time}}",
      "Get the keys for {{vehicle}} from Support Central.",
      "",
      "Return: {{return_time}}",
      "Leave at least half a tank, and put the keys in the drop box outside Support Central.",
    ].join("\n"),
  },
  {
    type: "SUV",
    area: null,
    content: [
      "Pickup: {{pickup_time}}",
      "Get the keys for {{vehicle}} from Support Central.",
      "",
      "Return: {{return_time}}",
      "Leave at least half a tank, and put the keys in the drop box outside Support Central.",
    ].join("\n"),
  },
  {
    type: "Van",
    area: null,
    content: [
      "Hi {{driver_first_name}},",
      "",
      "Pickup: {{pickup_time}}",
      "Get the keys from Support Central, then pick up {{vehicle}} from the east lot. Walk around it and check the tires before you leave.",
      "",
      "Return: {{return_time}}",
      "Fill the tank, take out any trash, and leave the keys in the drop box outside Support Central.",
      "",
      "Questions? Contact {{area_admins}}.",
    ].join("\n"),
  },
  {
    type: "Van",
    area: "Athletics",
    content: [
      "Athletics vans are kept at the field house.",
      "Van: {{vehicle}}",
      "Pickup: {{pickup_time}}. Get the keys from the equipment room.",
      "Return: {{return_time}}. Bring the keys back to the equipment room, and let a coach know if anything's wrong.",
      "Questions? Ask {{area_admins}}.",
    ].join("\n"),
  },
  {
    type: "Bus",
    area: null,
    content: [
      "A driver with a CDL is required. Do a walk-around inspection before leaving.",
      "Bus: {{vehicle}}",
      "Pickup: {{pickup_time}}, from the north lot.",
      "Return: {{return_time}}. Park in the north lot, fuel it up, and leave the keys with Facilities.",
    ].join("\n"),
  },
  {
    type: "Golf Cart",
    area: null,
    content: "Campus paths only. Plug {{vehicle}} in at the charging station by {{return_time}}.",
  },
  {
    type: "Truck",
    area: null,
    content: [
      "Truck: {{vehicle}}, parked at the Facilities building.",
      "Pickup: {{pickup_time}}. Strap down every load before you leave.",
      "Return: {{return_time}}. Sweep out the bed and leave the keys at the Facilities office.",
      "Questions? Contact {{area_admins}}.",
    ].join("\n"),
  },
];

/* ------------------------------------------------------------------------------------------------------------------ */
/* Vehicles and drivers                                                                                                */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * 17 vehicles, almost all ready to go. Three need attention: ATH-V02 is out of service (engine misfire) and still on
 * this week's trip to Cameron, FAC-T01's oil change is coming due, and ATH-V03 is retired.
 */
const FLEET = [
  vehicle("ATH-B01", "Athletics", "Bus", ["MCI", "J4500 Coach", 56], 2019, "Maroon"),
  vehicle("ATH-V01", "Athletics", "Van", ["Ford", "Transit 350", 15], 2022, "White"),
  vehicle("ATH-V02", "Athletics", "Van", ["Ford", "Transit 350", 15], 2021, "Silver"),
  vehicle("ATH-S01", "Athletics", "SUV", ["Chevrolet", "Tahoe", 8], 2023, "Black"),
  vehicle("ATH-V03", "Athletics", "Van", ["Ford", "E-350", 12], 2009, "White", { status: "retired" }),
  vehicle("MUS-V01", "Music", "Van", ["Mercedes-Benz", "Sprinter 2500", 12], 2023, "White"),
  vehicle("MUS-V02", "Music", "Van", ["Ford", "Transit 350", 15], 2020, "Gray"),
  vehicle("SPL-V01", "Spiritual Life", "Van", ["Ford", "Transit 350", 15], 2021, "Blue"),
  vehicle("STU-B01", "Student Life", "Bus", ["Thomas", "Saf-T-Liner C2", 40], 2018, "Yellow"),
  vehicle("STU-V01", "Student Life", "Van", ["Ford", "Transit 350", 15], 2022, "Maroon"),
  vehicle("STU-V02", "Student Life", "Van", ["Ford", "Transit 350", 15], 2024, "White"),
  vehicle("ADM-C01", "Admissions", "Car", ["Toyota", "Camry", 5], 2023, "Maroon"),
  vehicle("ADM-S01", "Admissions", "SUV", ["Honda", "Pilot", 8], 2024, "Silver"),
  vehicle("ADM-G01", "Admissions", "Golf Cart", ["Club Car", "Onward", 6], 2023, "White"),
  vehicle("FAC-T01", "Facilities", "Truck", ["Ford", "F-150", 5], 2019, "White"),
  vehicle("FAC-T02", "Facilities", "Truck", ["Ford", "F-250 Super Duty", 5], 2021, "White"),
  vehicle("FAC-G01", "Facilities", "Golf Cart", ["E-Z-GO", "Express S2", 2], 2021, "Green"),
];

/** Two staff bus drivers with CDLs, coaches and staff who drive, and students. Hannah Lee's license is up for renewal. */
const DRIVERS = [
  driver("Connor", "Giese", CONNOR, "405-555-0141", "2029-06-30", "approved"),
  driver("Frank", "Delgado", null, "405-555-0112", "2029-10-31", "approved", "OK", { hasCDL: true }),
  driver("Ray", "Whitaker", null, "405-555-0117", "2030-04-30", "approved", "OK", { hasCDL: true }),
  driver("Tom", "Garrison", "tom.garrison@oc.edu", "405-555-0104", "2030-12-31", "approved"),
  driver("Laura", "Simmons", "laura.simmons@oc.edu", "405-555-0107", "2030-02-28", "approved"),
  driver("Kendra", "Wallace", "kendra.wallace@oc.edu", "405-555-0109", "2031-05-31", "approved"),
  driver("Megan", "Hart", "megan.hart@oc.edu", "405-555-0121", "2030-09-30", "approved"),
  driver("Hector", "Alvarez", "hector.alvarez@oc.edu", "405-555-0123", "2029-01-31", "approved"),
  driver("Grace", "Kim", "grace.kim@oc.edu", "214-555-0106", "2031-07-31", "approved", "TX"),
  driver("Noah", "Patel", "noah.patel@oc.edu", "918-555-0105", "2032-04-30", "approved"),
  driver("Hannah", "Lee", "hannah.lee@oc.edu", "405-555-0108", isoDay(25), "approved"),
  driver("Jacob", "Miller", "jacob.miller@oc.edu", "580-555-0110", "2029-05-01", "pending"),
  driver("Wes", "Dalton", null, "405-555-0113", "2030-03-31", "former"),
];

/* ------------------------------------------------------------------------------------------------------------------ */
/* Destinations                                                                                                        */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Lone Star Conference road trips, Oklahoma City favorites, and two high schools typed in as custom stops. */
const PLACES = [
  place("Cameron University", "2800 W Gore Blvd", "Lawton", "OK", "73505", 34.6087, -98.436),
  place("Midwestern State University", "3410 Taft Blvd", "Wichita Falls", "TX", "76308", 33.871, -98.521),
  place("Lubbock Christian University", "5601 19th St", "Lubbock", "TX", "79407", 33.577, -101.942),
  place("West Texas A&M University", "2501 4th Ave", "Canyon", "TX", "79016", 34.9837, -101.9143),
  place("Texas Woman's University", "304 Administration Dr", "Denton", "TX", "76204", 33.2262, -97.1277),
  place("Angelo State University", "2601 W Avenue N", "San Angelo", "TX", "76909", 31.4413, -100.464),
  place("Oklahoma State University", "401 Whitehurst Hall", "Stillwater", "OK", "74078", 36.1257, -97.07),
  place("University of Central Oklahoma", "100 N University Dr", "Edmond", "OK", "73034", 35.6565, -97.472),
  place("Will Rogers World Airport", "7100 Terminal Dr", "Oklahoma City", "OK", "73159", 35.3931, -97.6007),
  place("Civic Center Music Hall", "201 N Walker Ave", "Oklahoma City", "OK", "73102", 35.4693, -97.5197),
  place("Regional Food Bank of Oklahoma", "3355 S Purdue Ave", "Oklahoma City", "OK", "73179", 35.433, -97.606),
  place("Oklahoma Children's Hospital", "1200 Children's Ave", "Oklahoma City", "OK", "73104", 35.4808, -97.4985),
  place("Devon Ice Rink", "300 SW 7th St", "Oklahoma City", "OK", "73109", 35.4602, -97.5168),
  place("Paycom Center", "100 W Reno Ave", "Oklahoma City", "OK", "73102", 35.4634, -97.5151),
  place("Orr Family Farm", "14400 S Western Ave", "Oklahoma City", "OK", "73170", 35.3297, -97.5302),
  place("Quartz Mountain Resort", "22469 Lodge Rd", "Lone Wolf", "OK", "73655", 34.8935, -99.3051),
  place("Lowe's Home Improvement", "1700 E 2nd St", "Edmond", "OK", "73034", 35.653, -97.45),
  place("Grainger Industrial Supply", "1201 S Rockwell Ave", "Oklahoma City", "OK", "73128", 35.451, -97.638),
  place("Edmond North High School", "215 W Covell Rd", "Edmond", "OK", "73003", 35.6735, -97.4815, false),
  place("Jenks High School", "205 E B St", "Jenks", "OK", "74037", 36.0226, -95.9707, false),
];

const tripMiles = tripMilesFor(PLACES);

/* ------------------------------------------------------------------------------------------------------------------ */
/* Vehicle requests                                                                                                    */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * 26 trips from about six weeks ago to six weeks out, most of them this week and next. `start`/`end` are day offsets
 * from the seed day; `time` is [startHour, endHour] for a timed trip (omit it for all day). `createdDaysAgo` overrides
 * when the request was made.
 */
const REQUESTS = [
  // Athletics: Lone Star Conference basketball on the road, and a cross country meet.
  {
    area: "Athletics", requester: "kendra.wallace@oc.edu", purpose: "Cross country meet at Oklahoma State",
    start: -40, end: -40, time: [6, 15], people: 12, drivers: ["Kendra Wallace"], destinations: ["Oklahoma State University"],
    status: "returned", approver: "marcus.bell@oc.edu", vehicles: ["ATH-V01"],
  },
  {
    area: "Athletics", requester: "tom.garrison@oc.edu", purpose: "Men's basketball at Cameron",
    start: -24, end: -24, time: [13, 23], people: 18, drivers: ["Frank Delgado"], destinations: ["Cameron University"],
    status: "returned", approver: "marcus.bell@oc.edu", vehicles: ["ATH-B01"],
  },
  {
    area: "Athletics", requester: "laura.simmons@oc.edu", purpose: "Women's basketball at Midwestern State",
    start: -5, end: -5, time: [11, 23], people: 17, drivers: ["Ray Whitaker"], destinations: ["Midwestern State University"],
    status: "returned", approver: J, vehicles: ["ATH-B01"],
  },
  {
    area: "Athletics", requester: "tom.garrison@oc.edu", purpose: "Men's basketball at Lubbock Christian",
    start: -4, end: -3, time: [9, 23], people: 18, drivers: ["Frank Delgado"], destinations: ["Lubbock Christian University"],
    status: "returned", approver: J, vehicles: ["ATH-B01"],
  },
  {
    // Still on ATH-V02, which went into the shop after it was assigned. J swaps in ATH-V01 during the demo.
    area: "Athletics", requester: "laura.simmons@oc.edu", purpose: "Women's basketball at Cameron",
    start: 2, end: 2, time: [12, 23], people: 14, drivers: ["Laura Simmons", "Kendra Wallace"], destinations: ["Cameron University"],
    status: "reserved", approver: J, vehicles: ["ATH-V02"], createdDaysAgo: 12,
  },
  {
    area: "Athletics", requester: "tom.garrison@oc.edu", purpose: "Men's basketball at West Texas A&M",
    start: 3, end: 4, people: 18, drivers: ["Frank Delgado"], destinations: ["West Texas A&M University"],
    status: "pending", createdDaysAgo: 2,
  },
  {
    area: "Athletics", requester: "tom.garrison@oc.edu", purpose: "Scrimmage at UCO",
    start: 6, end: 6, time: [16, 21], people: 16, drivers: ["Tom Garrison"], destinations: ["University of Central Oklahoma"],
    status: "cancelled", createdDaysAgo: 15,
  },
  {
    area: "Athletics", requester: "laura.simmons@oc.edu", purpose: "Women's basketball at Texas Woman's",
    start: 11, end: 11, people: 16, drivers: ["Ray Whitaker"], destinations: ["Texas Woman's University"],
    status: "awaiting_vehicle", approver: J, createdDaysAgo: 6,
  },
  {
    area: "Athletics", requester: "tom.garrison@oc.edu", purpose: "Men's basketball at Angelo State",
    start: 30, end: 31, people: 18, drivers: ["Frank Delgado"], destinations: ["Angelo State University"],
    status: "pending", createdDaysAgo: 1,
  },

  // Music
  {
    area: "Music", requester: "beth.calloway@oc.edu", purpose: "Chorale concert at the Civic Center",
    start: -19, end: -19, time: [15, 22], people: 24, drivers: ["Grace Kim", "Noah Patel"], destinations: ["Civic Center Music Hall"],
    status: "returned", approver: "elena.ruiz@oc.edu", vehicles: ["MUS-V01", "MUS-V02"],
  },
  {
    area: "Music", requester: "beth.calloway@oc.edu", purpose: "Christmas concert at the Civic Center",
    start: 3, end: 3, time: [15, 23], people: 26, drivers: ["Grace Kim", "Noah Patel"], destinations: ["Civic Center Music Hall"],
    status: "reserved", approver: "elena.ruiz@oc.edu", vehicles: ["MUS-V01", "MUS-V02"], createdDaysAgo: 20,
  },

  // Spiritual Life: Kathryn has one of each kind.
  {
    area: "Spiritual Life", requester: KATHRYN, purpose: "Serve day at the Regional Food Bank",
    start: -6, end: -6, time: [8, 14], people: 14, drivers: ["Connor Giese"], destinations: ["Regional Food Bank of Oklahoma"],
    status: "returned", approver: "caleb.turner@oc.edu", vehicles: ["SPL-V01"],
  },
  {
    area: "Spiritual Life", requester: KATHRYN, purpose: "Christmas caroling at Oklahoma Children's Hospital",
    start: 2, end: 2, time: [18, 21], people: 12, drivers: ["Connor Giese"], destinations: ["Oklahoma Children's Hospital"],
    status: "reserved", approver: "caleb.turner@oc.edu", vehicles: ["SPL-V01"], createdDaysAgo: 10,
  },
  {
    area: "Spiritual Life", requester: KATHRYN, purpose: "Student leadership retreat at Quartz Mountain",
    start: 38, end: 39, people: 14, drivers: ["Connor Giese", "Noah Patel"], destinations: ["Quartz Mountain Resort"],
    status: "pending", createdDaysAgo: 1,
  },
  {
    area: "Spiritual Life", requester: KATHRYN, purpose: "Day of service at the Regional Food Bank",
    start: 41, end: 41, time: [8, 14], people: 14, drivers: ["Connor Giese"], destinations: ["Regional Food Bank of Oklahoma"],
    status: "awaiting_vehicle", approver: "caleb.turner@oc.edu", createdDaysAgo: 4,
  },

  // Student Life: Connor's trips, and the airport runs around breaks.
  {
    area: "Student Life", requester: CONNOR, purpose: "Fall hayride at Orr Family Farm",
    start: -38, end: -38, time: [17, 22], people: 36, drivers: ["Frank Delgado"], destinations: ["Orr Family Farm"],
    status: "returned", approver: "jasmine.ortiz@oc.edu", vehicles: ["STU-B01"],
  },
  {
    area: "Student Life", requester: "jasmine.ortiz@oc.edu", purpose: "Thanksgiving airport run",
    start: -14, end: -14, time: [6, 12], people: 13, drivers: ["Connor Giese"], destinations: ["Will Rogers World Airport"],
    status: "returned", approver: "jasmine.ortiz@oc.edu", vehicles: ["STU-V01"],
  },
  {
    // Last night's trip: Connor marks it returned during the demo.
    area: "Student Life", requester: CONNOR, purpose: "Ice skating at the Devon Ice Rink",
    start: -1, end: -1, time: [18, 22], people: 14, drivers: ["Connor Giese"], destinations: ["Devon Ice Rink"],
    status: "reserved", approver: "jasmine.ortiz@oc.edu", vehicles: ["STU-V01"], createdDaysAgo: 9,
  },
  {
    area: "Student Life", requester: "jasmine.ortiz@oc.edu", purpose: "End-of-semester airport run",
    start: 4, end: 4, time: [5, 12], people: 22, drivers: ["Connor Giese", "Hannah Lee"], destinations: ["Will Rogers World Airport"],
    status: "reserved", approver: "jasmine.ortiz@oc.edu", vehicles: ["STU-V01", "STU-V02"], createdDaysAgo: 18,
  },
  {
    area: "Student Life", requester: CONNOR, purpose: "Thunder game at the Paycom Center",
    start: 36, end: 36, time: [17, 23], people: 14, drivers: ["Connor Giese"], destinations: ["Paycom Center"],
    status: "pending", createdDaysAgo: 1,
  },

  // Admissions
  {
    area: "Admissions", requester: "megan.hart@oc.edu", purpose: "College night at Edmond North",
    start: -26, end: -26, time: [17, 21], people: 3, drivers: ["Megan Hart"], destinations: ["Edmond North High School"],
    status: "returned", approver: "priya.natarajan@oc.edu", vehicles: ["ADM-C01"],
  },
  {
    area: "Admissions", requester: "megan.hart@oc.edu", purpose: "Pick up visiting families at the airport",
    start: 1, end: 1, time: [9, 12], people: 6, drivers: ["Megan Hart"], destinations: ["Will Rogers World Airport"],
    status: "reserved", approver: "priya.natarajan@oc.edu", vehicles: ["ADM-S01"], createdDaysAgo: 8,
  },
  {
    area: "Admissions", requester: "megan.hart@oc.edu", purpose: "College fair at Jenks High School",
    start: 7, end: 7, time: [7, 15], people: 2, drivers: ["Megan Hart"], destinations: ["Jenks High School"],
    status: "reserved", approver: "priya.natarajan@oc.edu", vehicles: ["ADM-C01"], createdDaysAgo: 16,
  },

  // Facilities
  {
    area: "Facilities", requester: "hector.alvarez@oc.edu", purpose: "Ice melt and salt from Lowe's",
    start: -20, end: -20, time: [8, 10], people: 2, drivers: ["Hector Alvarez"], destinations: ["Lowe's Home Improvement"],
    status: "returned", approver: "wendy.okafor@oc.edu", vehicles: ["FAC-T01"],
  },
  {
    // Out today.
    area: "Facilities", requester: "hector.alvarez@oc.edu", purpose: "Equipment pickup at Grainger",
    start: 0, end: 0, time: [8, 16], people: 2, drivers: ["Hector Alvarez"], destinations: ["Grainger Industrial Supply"],
    status: "reserved", approver: "wendy.okafor@oc.edu", vehicles: ["FAC-T02"], createdDaysAgo: 5,
  },
  {
    area: "Facilities", requester: "wendy.okafor@oc.edu", purpose: "Haul choir risers to the Civic Center",
    start: 3, end: 3, time: [8, 12], people: 2, drivers: ["Hector Alvarez"], destinations: ["Civic Center Music Hall"],
    status: "reserved", approver: "wendy.okafor@oc.edu", vehicles: ["FAC-T01"], createdDaysAgo: 7,
  },
];

/* ------------------------------------------------------------------------------------------------------------------ */
/* Issue reports and maintenance needs                                                                                 */
/* ------------------------------------------------------------------------------------------------------------------ */

/** One pending, so admins have something to clear; the rest were handled. */
const ISSUE_REPORTS = [
  {
    vehicle: "ATH-V02", author: "kendra.wallace@oc.edu", assignee: LANA, type: "maintenance", daysAgo: 4,
    description: "Check-engine light came on during the drive back from practice, and the engine shakes at stoplights.",
    status: "moved_to_maintenance", resolvedAt: isoDay(-3),
  },
  {
    vehicle: "ATH-B01", request: "Men's basketball at Lubbock Christian", author: "tom.garrison@oc.edu", type: "low_gas", daysAgo: 2,
    description: "Came back with about an eighth of a tank. The team needed to get home, so we didn't stop for fuel.",
    status: "pending",
  },
  {
    vehicle: "SPL-V01", request: "Serve day at the Regional Food Bank", author: KATHRYN, assignee: "hector.alvarez@oc.edu",
    type: "dirty", daysAgo: 6, description: "Cardboard scraps and mud on the floor mats after loading boxes.",
    status: "resolved", resolvedAt: isoDay(-5),
  },
  {
    vehicle: "STU-V01", request: "Thanksgiving airport run", author: CONNOR, assignee: LANA, type: "other", daysAgo: 14,
    description: "The USB charger in the dash doesn't work.", status: "resolved", resolvedAt: isoDay(-11),
  },
];

/** `issueReportIndex` is the report the need came from. SPL-V01's was closed out by a service visit. */
const MAINTENANCE_NEEDS = [
  {
    issueReportIndex: 0, vehicle: "ATH-V02", author: J, assignee: LANA, daysAgo: 3,
    title: "Engine misfire", description: "Check-engine light and a rough idle. Likely a coil pack or spark plugs.",
    outOfService: true, priority: "High", status: "In Progress",
  },
  {
    issueReportIndex: null, vehicle: "FAC-T01", author: LANA, assignee: LANA, daysAgo: 1,
    title: "Oil change coming due", description: "Less than 500 miles left before its next oil change. Book it next week.",
    outOfService: false, priority: "Low", status: "Open",
  },
  {
    issueReportIndex: null, vehicle: "STU-B01", author: "jasmine.ortiz@oc.edu", daysAgo: 5,
    title: "Replace worn wiper blades", description: "Wipers streak across the windshield. Replace them before winter weather.",
    outOfService: false, priority: "Medium", status: "Open",
  },
  {
    issueReportIndex: null, vehicle: "SPL-V01", author: "caleb.turner@oc.edu", assignee: LANA, daysAgo: 16,
    title: "Brakes squeak when stopping", description: "Squealing from the front brakes at low speed.",
    outOfService: false, priority: "Medium", status: "Completed", resolvedAt: isoDay(-12),
  },
];

/* ------------------------------------------------------------------------------------------------------------------ */
/* Mileage and service history                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Each vehicle's service visits `[daysAgo, odometer, services, need]` and readings `[daysAgo, odometer]`. Everything is
 * serviced on schedule except FAC-T01, whose oil change is under 500 miles away. Readings come after most trips, so the
 * odometers include them.
 */
const HISTORY_PLAN = {
  "ATH-B01": { visits: [[150, 69800, INSPECTION], [30, 71200, OIL]], readings: [[2, 72950]] },
  "ATH-V01": { visits: [[200, 28400, INSPECTION], [45, 33100, OIL]], readings: [[3, 34050]] },
  "ATH-V02": { visits: [[180, 35200, INSPECTION], [70, 39400, OIL]], readings: [[4, 41200]] },
  "ATH-S01": { visits: [[160, 14100, INSPECTION], [50, 17800, OIL]], readings: [[6, 18900]] },
  "ATH-V03": { visits: [[420, 151000, EVERY_SERVICE]], readings: [[400, 151300]] },
  "MUS-V01": { visits: [[210, 11800, INSPECTION], [35, 15600, OIL]], readings: [[5, 16200]] },
  "MUS-V02": { visits: [[240, 42100, INSPECTION], [80, 46900, OIL]], readings: [[5, 48300]] },
  "SPL-V01": {
    visits: [[230, 31800, ["Annual safety inspection"]], [60, 36200, OIL], [12, 37650, ["Brake inspection"], 3]],
    readings: [[1, 37800]],
  },
  "STU-B01": { visits: [[190, 81000, INSPECTION], [40, 84500, OIL]], readings: [[7, 85100]] },
  "STU-V01": { visits: [[170, 22600, INSPECTION], [25, 26900, OIL]], readings: [[2, 27400]] },
  "STU-V02": { visits: [[90, 4100, EVERY_SERVICE]], readings: [[8, 6900]] },
  "ADM-C01": { visits: [[200, 18200, INSPECTION], [55, 22800, OIL]], readings: [[3, 23900]] },
  "ADM-S01": { visits: [[120, 8600, EVERY_SERVICE]], readings: [[4, 11300]] },
  "ADM-G01": { visits: [[100, 640, EVERY_SERVICE]], readings: [[10, 702]] },
  "FAC-T01": { visits: [[240, 60200, INSPECTION], [110, 64000, OIL]], readings: [[3, 68650]] },
  "FAC-T02": { visits: [[150, 39500, INSPECTION], [30, 43800, OIL]], readings: [[5, 44400]] },
  "FAC-G01": { visits: [[60, 2210, EVERY_SERVICE]], readings: [[5, 2265]] },
};

const HISTORY = buildHistory(
  HISTORY_PLAN,
  [LANA, "hector.alvarez@oc.edu"],
  [LANA, "hector.alvarez@oc.edu", J, "jasmine.ortiz@oc.edu"],
);

/* ------------------------------------------------------------------------------------------------------------------ */
/* Notes                                                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

const THREADS = [
  {
    request: "Women's basketball at Cameron", daysAgo: 2,
    notes: [
      [J, "ATH-V02 is in the shop for an engine misfire. If it isn't back in time, I'll move this trip to ATH-V01."],
      ["laura.simmons@oc.edu", "Thanks! We need to leave by noon either way."],
    ],
  },
  {
    request: "Men's basketball at West Texas A&M", daysAgo: 1,
    notes: [["tom.garrison@oc.edu", "We'd like to leave by noon the first day so the team can shoot around in Canyon that evening."]],
  },
  {
    request: "Christmas concert at the Civic Center", daysAgo: 4,
    notes: [
      ["elena.ruiz@oc.edu", "Facilities is hauling the risers that morning, so the vans only carry the choir.", false],
      ["beth.calloway@oc.edu", "Call time is 4:00, so we'll leave campus right at 3:00."],
    ],
  },
  {
    request: "Ice skating at the Devon Ice Rink", daysAgo: 8,
    notes: [
      ["jasmine.ortiz@oc.edu", "Approved! Please have everyone back on campus by 10:30."],
      [CONNOR, "Will do. Thanks!"],
    ],
  },
  {
    request: "Student leadership retreat at Quartz Mountain", daysAgo: 1,
    notes: [
      [KATHRYN, "This is for our 14 student ministry leaders. We'd stay one night at the lodge."],
      ["caleb.turner@oc.edu", "Sounds great. I'll approve it once the lodge confirms our rooms."],
    ],
  },
  {
    request: "Pick up visiting families at the airport", daysAgo: 3,
    notes: [["megan.hart@oc.edu", "Two families land at 9:40 on the same flight. I'll text them where to meet."]],
  },
  { report: 2, daysAgo: 6, notes: [["hector.alvarez@oc.edu", "Vacuumed it out and wiped down the seats. Thanks for letting us know!"]] },
  { report: 3, daysAgo: 11, notes: [[LANA, "Replaced the fuse. The charger works again."]] },
  {
    need: 0, daysAgo: 3,
    notes: [
      [LANA, "Code reader shows P0300, a random misfire. Ordered new coil packs and plugs.", false],
      [J, "Thanks. It's on the women's team trip to Cameron this week, so let me know if it won't be ready."],
      [LANA, "Parts are on the way. It should be back on the road in a couple of days."],
    ],
  },
  { need: 2, daysAgo: 5, notes: [["jasmine.ortiz@oc.edu", "The bus doesn't have a trip until next semester, so this isn't urgent."]] },
  { need: 3, daysAgo: 12, notes: [[LANA, "Replaced the front pads and checked the rotors. Back in service."]] },
];

/* ------------------------------------------------------------------------------------------------------------------ */
/* The dataset                                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

/** In the shape seed.mjs writes (see DEV_DATA there). */
export const DEMO_DATA = {
  areas: AREAS,
  users: [...DEMO_TEAM, ...STAFF, ...STUDENTS],
  vehicleTypes: VEHICLE_TYPES,
  serviceTypes: SERVICE_TYPES,
  instructions: INSTRUCTIONS,
  vehicles: withPlates(FLEET),
  drivers: DRIVERS,
  destinations: destinationsOf(PLACES),
  tripMiles,
  requests: REQUESTS,
  issueReports: ISSUE_REPORTS,
  maintenanceNeeds: MAINTENANCE_NEEDS,
  mileageLogs: HISTORY.mileageLogs,
  serviceLogs: HISTORY.serviceLogs,
  notes: notesFrom(THREADS),
};

/** Who to sign in as for each role (Feature 24 FR-005). */
export const DEMO_ACCOUNTS = { admin: ISAIAH, areaAdmin: J, maintenance: LANA, requesterDriver: CONNOR, requester: KATHRYN };
