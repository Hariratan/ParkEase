// AUTO-GENERATED from the brochure-derived master dataset.
// Source: LPU Division of Security and Safety brochure, Chapter 4
// (Traffic and Parking Management Within Campus), recompiled 2021.
// Do not add capacities, live occupancy or coordinates here: none are verified.

export const datasetMeta = {
  "title": "ParkEase LPU Parking Master Dataset",
  "source": "User-uploaded LPU Division of Security and Safety brochure, Chapter 4: Traffic and Parking Management Within Campus",
  "versionNote": "The brochure states it was recompiled in 2021; verify current arrangements with LPU Security before operational use.",
  "officialSummary": {
    "VIP": 1,
    "Reserved": 3,
    "Designated": 10,
    "Day Parking": 9,
    "Hostel Parking": 10,
    "total": 33
  },
  "recordCount": 35,
  "dataQualityNotes": [
    "No parking capacities or live occupancy values are provided in the source; none are included.",
    "P-1 appears in both Day Parking and Hostel Parking tables; they are kept as separate category records.",
    "The Designated Parking table includes one entry with parking number '-' between Blocks 25 and 26; no ID has been invented.",
    "P-18A and P-18B appear in a separate staff parking/route table and are included as supplementary records, not among the official 33-category summary.",
    "P-9 has student gym access windows in the Day Parking table and a separate staff/Uni Hotel restriction on printed page 165; the dataset flags this for verification rather than silently resolving it.",
    "The brochure contains wording/layout ambiguities in some eligibility cells; source wording is preserved and verification is recommended."
  ]
};

export const buildings = [
  {
    "code": "B01",
    "name": "Block 1",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B02",
    "name": "Block 2",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B03",
    "name": "Block 3",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B04",
    "name": "Block 4",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B05",
    "name": "Block 5",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B06",
    "name": "Block 6",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B07",
    "name": "Block 7",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B08",
    "name": "Block 8",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B09",
    "name": "Block 9",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B10",
    "name": "Block 10",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B11",
    "name": "Block 11",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B12",
    "name": "Block 12",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B13",
    "name": "Block 13",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B14",
    "name": "Block 14",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B15",
    "name": "Block 15",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B16",
    "name": "Block 16",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B17",
    "name": "Block 17",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B18",
    "name": "Block 18",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B19",
    "name": "Block 19",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B20",
    "name": "Block 20",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B21",
    "name": "Block 21",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B22",
    "name": "Block 22",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B23",
    "name": "Block 23",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B24",
    "name": "Block 24",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B25",
    "name": "Block 25",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B26",
    "name": "Block 26",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B27",
    "name": "Block 27",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B28",
    "name": "Block 28",
    "zone": "blocks-15-28",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B29",
    "name": "Block 29",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B30",
    "name": "Block 30",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B31",
    "name": "Block 31",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B32",
    "name": "Block 32",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B33",
    "name": "Block 33",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B34",
    "name": "Block 34",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B35",
    "name": "Block 35",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B36",
    "name": "Block 36",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B37",
    "name": "Block 37",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B38",
    "name": "Block 38",
    "zone": "blocks-29-38",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B40",
    "name": "Block 40",
    "zone": "blocks-39-42",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B41",
    "name": "Block 41",
    "zone": "blocks-39-42",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B42",
    "name": "Block 42",
    "zone": "blocks-39-42",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B55",
    "name": "Block 55",
    "zone": "blocks-55-58",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B56",
    "name": "Block 56",
    "zone": "blocks-55-58",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B57",
    "name": "Block 57",
    "zone": "blocks-55-58",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B58",
    "name": "Block 58",
    "zone": "blocks-55-58",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B3A",
    "name": "Block 3A",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "B8C",
    "name": "Block 8C",
    "zone": "blocks-1-14",
    "kind": "academic",
    "note": "Building name is not listed in the parking source. Rename it in the admin dashboard once campus records are confirmed."
  },
  {
    "code": "GH1",
    "name": "GH-1",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "GH2",
    "name": "GH-2",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "GH3",
    "name": "GH-3",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "GH4",
    "name": "GH-4",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "GH5",
    "name": "GH-5",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "GH6",
    "name": "GH-6",
    "zone": "girls-hostel-area",
    "kind": "hostel",
    "note": "Girls hostel referenced in the hostel parking table."
  },
  {
    "code": "BH1",
    "name": "BH-1",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH2",
    "name": "BH-2",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH3",
    "name": "BH-3",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH4",
    "name": "BH-4",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH5",
    "name": "BH-5",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH6",
    "name": "BH-6",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH7",
    "name": "BH-7",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "BH8",
    "name": "BH-8",
    "zone": "boys-hostel-area",
    "kind": "hostel",
    "note": "Boys hostel referenced in the hostel parking table."
  },
  {
    "code": "SBRM",
    "name": "SBRM Auditorium",
    "zone": "landmarks",
    "kind": "landmark",
    "note": "Auditorium referenced in the reserved and day parking tables."
  },
  {
    "code": "UNIPOLIS",
    "name": "Baldev Raj Mittal UniPolis",
    "zone": "landmarks",
    "kind": "landmark",
    "note": "Referenced in the reserved parking table."
  },
  {
    "code": "ANIMAL_HOUSE",
    "name": "Animal House",
    "zone": "landmarks",
    "kind": "landmark",
    "note": "Referenced in the designated parking table."
  }
];

export const parkingLocations = [
  {
    "id": "vip-01",
    "code": "VIP-01",
    "parkingCode": "P",
    "name": "VIP parking P — Between Block 29 and Block 30",
    "category": "vip",
    "categoryLabel": "VIP",
    "location": "Between Block 29 and Block 30",
    "primaryBuildingCode": "B29",
    "servesBuildingCodes": [
      "B29",
      "B30"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Official vehicles of the Chancellor; official vehicles of the Pro-Chancellor; vehicles of visiting VVIPs. VIP/VVIP authorization only.",
    "timings": "Not separately stated in the VIP table",
    "authorisedUsers": "Official vehicles of the Chancellor; official vehicles of the Pro-Chancellor; vehicles of visiting VVIPs",
    "specialConditions": "VIP/VVIP authorization only",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "160",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "res-01",
    "code": "RES-01",
    "parkingCode": "P-3",
    "name": "Reserved parking P-3 — Block 2 Auditorium, VIP entrance / outside SBRM Auditorium",
    "category": "reserved",
    "categoryLabel": "Reserved",
    "location": "Block 2 Auditorium, VIP entrance / outside SBRM Auditorium",
    "primaryBuildingCode": "B02",
    "servesBuildingCodes": [
      "B02",
      "SBRM"
    ],
    "vehicleTypes": [
      "not-specified"
    ],
    "accessScope": "visitors",
    "rules": "Vehicles of VIPs and visitors for a particular university event. To be parked outside SBRM Auditorium for the relevant university event.",
    "timings": "Not separately stated; event-specific",
    "authorisedUsers": "Vehicles of VIPs and visitors for a particular university event",
    "specialConditions": "To be parked outside SBRM Auditorium for the relevant university event",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "160",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "res-02",
    "code": "RES-02",
    "parkingCode": "P-4",
    "name": "Reserved parking P-4 — Front of Block 3A",
    "category": "reserved",
    "categoryLabel": "Reserved",
    "location": "Front of Block 3A",
    "primaryBuildingCode": "B3A",
    "servesBuildingCodes": [
      "B3A"
    ],
    "vehicleTypes": [
      "four-wheeler",
      "ambulance"
    ],
    "accessScope": "restricted",
    "rules": "Ambulances. Ambulance parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "Ambulances",
    "specialConditions": "Ambulance parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "160",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "res-03",
    "code": "RES-03",
    "parkingCode": "P-11",
    "name": "Reserved parking P-11 — Baldev Raj Mittal Unipolis",
    "category": "reserved",
    "categoryLabel": "Reserved",
    "location": "Baldev Raj Mittal Unipolis",
    "primaryBuildingCode": "UNIPOLIS",
    "servesBuildingCodes": [
      "UNIPOLIS"
    ],
    "vehicleTypes": [
      "not-specified"
    ],
    "accessScope": "restricted",
    "rules": "VVIP parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "VVIP parking",
    "specialConditions": "VVIP parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "160",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-01",
    "code": "DES-01",
    "parkingCode": "P-5",
    "name": "Designated parking P-5 — Rear of Block 3A",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Rear of Block 3A",
    "primaryBuildingCode": "B3A",
    "servesBuildingCodes": [
      "B3A"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Official vehicles of Director General, Dean (LFAMS), and Duty Medical Officer. Designated official parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "Official vehicles of Director General, Dean (LFAMS), and Duty Medical Officer",
    "specialConditions": "Designated official parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-02",
    "code": "DES-02",
    "parkingCode": "P-6",
    "name": "Designated parking P-6 — Near Animal House",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Near Animal House",
    "primaryBuildingCode": "ANIMAL_HOUSE",
    "servesBuildingCodes": [
      "ANIMAL_HOUSE"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Vehicles of Chief Engineer (CE) and Chief Architect (Arch) office staff and contractor. Incoming route from Main Gate: over the bridge, in front of Block 8-B, then Block 8-A.",
    "timings": "Not separately stated",
    "authorisedUsers": "Vehicles of Chief Engineer (CE) and Chief Architect (Arch) office staff and contractor",
    "specialConditions": "Incoming route from Main Gate: over the bridge, in front of Block 8-B, then Block 8-A",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-03",
    "code": "DES-03",
    "parkingCode": "P-7",
    "name": "Designated parking P-7 — Block 6",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Block 6",
    "primaryBuildingCode": "B06",
    "servesBuildingCodes": [
      "B06"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Official vehicles of Chief Engineer and Chief Architect and their visitors. Incoming route from Main Gate: over the bridge, in front of Block 8-B, then Block 8-A.",
    "timings": "Not separately stated",
    "authorisedUsers": "Official vehicles of Chief Engineer and Chief Architect and their visitors",
    "specialConditions": "Incoming route from Main Gate: over the bridge, in front of Block 8-B, then Block 8-A",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-04",
    "code": "DES-04",
    "parkingCode": "P-10",
    "name": "Designated parking P-10 — Block 14",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Block 14",
    "primaryBuildingCode": "B14",
    "servesBuildingCodes": [
      "B14"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Official vehicle of Executive Dean (LFBA). Designated official parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "Official vehicle of Executive Dean (LFBA)",
    "specialConditions": "Designated official parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-05",
    "code": "DES-05",
    "parkingCode": "P-16",
    "name": "Designated parking P-16 — Between Block 31 and Block 32",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Between Block 31 and Block 32",
    "primaryBuildingCode": "B31",
    "servesBuildingCodes": [
      "B31",
      "B32"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Official vehicles of Vice-Chancellor, Pratham Mittal, Vaibhav Mittal, Aman Mittal, and Dr. LoviRaj Gupta. Designated official parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "Official vehicles of Vice-Chancellor, Pratham Mittal, Vaibhav Mittal, Aman Mittal, and Dr. LoviRaj Gupta",
    "specialConditions": "Designated official parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-06",
    "code": "DES-06",
    "parkingCode": "Not assigned (shown as '-')",
    "name": "Designated parking — Between Block 25 and Block 26",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Between Block 25 and Block 26",
    "primaryBuildingCode": "B25",
    "servesBuildingCodes": [
      "B25",
      "B26"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Director General. No parking ID is printed in the brochure; do not invent one.",
    "timings": "Not separately stated",
    "authorisedUsers": "Director General",
    "specialConditions": "No parking ID is printed in the brochure; do not invent one",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-07",
    "code": "DES-07",
    "parkingCode": "P-17",
    "name": "Designated parking P-17 — Alongside Blocks 31 to 34 on red pavers",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Alongside Blocks 31 to 34 on red pavers",
    "primaryBuildingCode": "B31",
    "servesBuildingCodes": [
      "B31",
      "B32",
      "B33",
      "B34"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Named authorised officials listed in the brochure: Robin Sharma; Dr. Rajeev Sobti; Dr. Puneet Sikand; Dr. Manish Gupta; Vinay Anand; Dr. Namita Kaur; Manish Kumar; Soosan Chhabra; Dr. Ashwani Tiwari; Narinder Garcha; Dr. Sunaina Ahuja; Gaurav Gupta; Manohar Sharma; Dr. Harpal Thethi; Navdeep Dhaliwal; Dr. Amit Dutt; Amandeep Nagpal; Dr. Gaurav Sethi; Prof. Bhupinder Verma. Access restricted to authorised persons listed in the source.",
    "timings": "Not separately stated",
    "authorisedUsers": "Named authorised officials listed in the brochure: Robin Sharma; Dr. Rajeev Sobti; Dr. Puneet Sikand; Dr. Manish Gupta; Vinay Anand; Dr. Namita Kaur; Manish Kumar; Soosan Chhabra; Dr. Ashwani Tiwari; Narinder Garcha; Dr. Sunaina Ahuja; Gaurav Gupta; Manohar Sharma; Dr. Harpal Thethi; Navdeep Dhaliwal; Dr. Amit Dutt; Amandeep Nagpal; Dr. Gaurav Sethi; Prof. Bhupinder Verma",
    "specialConditions": "Access restricted to authorised persons listed in the source",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-08",
    "code": "DES-08",
    "parkingCode": "P-20A",
    "name": "Designated parking P-20A — Rear side of Block 42",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Rear side of Block 42",
    "primaryBuildingCode": "B42",
    "servesBuildingCodes": [
      "B42"
    ],
    "vehicleTypes": [
      "two-wheeler"
    ],
    "accessScope": "vendors",
    "rules": "Authorised vendors for food distribution only. Vendor authorisation required; 2-wheelers only as listed.",
    "timings": "Not separately stated",
    "authorisedUsers": "Authorised vendors for food distribution only",
    "specialConditions": "Vendor authorisation required; 2-wheelers only as listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-09",
    "code": "DES-09",
    "parkingCode": "P-20B",
    "name": "Designated parking P-20B — Block 40",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Block 40",
    "primaryBuildingCode": "B40",
    "servesBuildingCodes": [
      "B40"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Personal vehicles of Executive Deans and Deans; official vehicle of CSO; fire tender; agriculture vehicles. Designated authorised-use parking.",
    "timings": "Not separately stated",
    "authorisedUsers": "Personal vehicles of Executive Deans and Deans; official vehicle of CSO; fire tender; agriculture vehicles",
    "specialConditions": "Designated authorised-use parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "des-10",
    "code": "DES-10",
    "parkingCode": "P-22",
    "name": "Designated parking P-22 — Block 41-D",
    "category": "designated",
    "categoryLabel": "Designated",
    "location": "Block 41-D",
    "primaryBuildingCode": "B41",
    "servesBuildingCodes": [
      "B41"
    ],
    "vehicleTypes": [
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "Personal vehicles of Executive Deans and Deans; any other vehicles with special permission from the Chancellor/Pro-Chancellor. Special permission required for other vehicles.",
    "timings": "Not separately stated",
    "authorisedUsers": "Personal vehicles of Executive Deans and Deans; any other vehicles with special permission from the Chancellor/Pro-Chancellor",
    "specialConditions": "Special permission required for other vehicles",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "161",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-01",
    "code": "DAY-01",
    "parkingCode": "P-1",
    "name": "Day parking P-1 — Main Gate 1-A",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Main Gate 1-A",
    "primaryBuildingCode": "B01",
    "servesBuildingCodes": [
      "B01",
      "B02",
      "B03",
      "B04",
      "B05",
      "B06",
      "B07",
      "B08",
      "B09",
      "B10",
      "B11",
      "B12",
      "B13",
      "B14"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "students",
    "rules": "Day Scholar students with academics in Blocks 1–14; university official vehicles; e-rickshaws; faculty and staff of Blocks 1, 2 and 3; Campus Hospital staff. Overnight stay in day parking requires written approval from the concerned sector Security Officer.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Day Scholar students with academics in Blocks 1–14; university official vehicles; e-rickshaws; faculty and staff of Blocks 1, 2 and 3; Campus Hospital staff",
    "specialConditions": "Overnight stay in day parking requires written approval from the concerned sector Security Officer",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-02",
    "code": "DAY-02",
    "parkingCode": "P-2",
    "name": "Day parking P-2 — Eastern Gate",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Eastern Gate",
    "primaryBuildingCode": "B01",
    "servesBuildingCodes": [
      "B01",
      "B02",
      "B03",
      "SBRM"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "mixed",
    "rules": "Vendors of Blocks 1–3; visitors of Blocks 1–3; parking during SBRM Auditorium events; users for Buildings 6–8; four reserved spaces for hotel visitors. Table lists multiple purposes and user groups; confirm event/hotel arrangements with Security.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Vendors of Blocks 1–3; visitors of Blocks 1–3; parking during SBRM Auditorium events; users for Buildings 6–8; four reserved spaces for hotel visitors",
    "specialConditions": "Table lists multiple purposes and user groups; confirm event/hotel arrangements with Security",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-03",
    "code": "DAY-03",
    "parkingCode": "P-9",
    "name": "Day parking P-9 — Block 8C",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Block 8C",
    "primaryBuildingCode": "B8C",
    "servesBuildingCodes": [
      "B8C",
      "GH1",
      "GH2",
      "GH3"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "mixed",
    "rules": "Gym-using students during the stated special windows; vendors of GH-1, GH-2 and GH-4; staff working in Buildings 6, 7 and 8; guests staying in Uni Hotel. Source gives both student gym windows (printed page 162) and a separate restriction to staff of Buildings 6–8 and Uni Hotel guests (printed page 165). Treat student gym access as a stated special exception and verify current practice with Security..",
    "timings": "General day parking 07:00–19:00; student gym use stated as 05:00–07:00 and 17:00–22:00",
    "authorisedUsers": "Gym-using students during the stated special windows; vendors of GH-1, GH-2 and GH-4; staff working in Buildings 6, 7 and 8; guests staying in Uni Hotel",
    "specialConditions": "Source gives both student gym windows (printed page 162) and a separate restriction to staff of Buildings 6–8 and Uni Hotel guests (printed page 165). Treat student gym access as a stated special exception and verify current practice with Security.",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162; 165",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-04",
    "code": "DAY-04",
    "parkingCode": "P-13",
    "name": "Day parking P-13 — Outside Western Gate",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Outside Western Gate",
    "primaryBuildingCode": "B15",
    "servesBuildingCodes": [
      "B15",
      "B16",
      "B17",
      "B18",
      "B19",
      "B20",
      "B21",
      "B22",
      "B23",
      "B24",
      "B25",
      "B26",
      "B27",
      "B28",
      "B29",
      "B30",
      "B31",
      "B32",
      "B33",
      "B34",
      "B35",
      "B36",
      "B37",
      "B38"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "students",
    "rules": "Day Scholar students with academics in Blocks 15–38; university buses. Listed for Blocks 15–38 and university buses.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Day Scholar students with academics in Blocks 15–38; university buses",
    "specialConditions": "Listed for Blocks 15–38 and university buses",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-05",
    "code": "DAY-05",
    "parkingCode": "P-15A",
    "name": "Day parking P-15A — Rear side of Block 20",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Rear side of Block 20",
    "primaryBuildingCode": "B20",
    "servesBuildingCodes": [
      "B20"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "mixed",
    "rules": "Faculty/staff coming from and going towards Jalandhar side; certain Day Scholar student vehicles with RFID for Southern Gate parking for limited timings; visitors and vendors; staff and vendors of Buildings 16, 18, 19, 20 and 21 (route table). Also appears in the route/parking table for staff serving Buildings 16, 18, 19, 20 and 21.",
    "timings": "07:00–19:00 (general day-parking window); limited timings apply to specified RFID student vehicles",
    "authorisedUsers": "Faculty/staff coming from and going towards Jalandhar side; certain Day Scholar student vehicles with RFID for Southern Gate parking for limited timings; visitors and vendors; staff and vendors of Buildings 16, 18, 19, 20 and 21 (route table)",
    "specialConditions": "Also appears in the route/parking table for staff serving Buildings 16, 18, 19, 20 and 21",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162; 164",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-06",
    "code": "DAY-06",
    "parkingCode": "P-15B",
    "name": "Day parking P-15B — Near Block 25",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Near Block 25",
    "primaryBuildingCode": "B25",
    "servesBuildingCodes": [
      "B25",
      "B26",
      "B27",
      "B28",
      "B38"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "mixed",
    "rules": "Staff and vendors of Buildings 25–28 and 38; visitors; certain Day Scholar student vehicles with RFID for Southern Gate parking for limited timings. Also appears in route/parking table for Buildings 25–28.",
    "timings": "07:00–19:00 (general day-parking window); limited timings apply to specified RFID student vehicles",
    "authorisedUsers": "Staff and vendors of Buildings 25–28 and 38; visitors; certain Day Scholar student vehicles with RFID for Southern Gate parking for limited timings",
    "specialConditions": "Also appears in route/parking table for Buildings 25–28",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162; 164",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-07",
    "code": "DAY-07",
    "parkingCode": "P-18",
    "name": "Day parking P-18 — Block 30",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Block 30",
    "primaryBuildingCode": "B29",
    "servesBuildingCodes": [
      "B29",
      "B30",
      "B31",
      "B32",
      "B33",
      "B34",
      "B35",
      "B36",
      "B37"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "mixed",
    "rules": "Staff and vendors of Buildings 29–37; visitors; buses. Table lists visitors and buses; confirm exact allocation with Security.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Staff and vendors of Buildings 29–37; visitors; buses",
    "specialConditions": "Table lists visitors and buses; confirm exact allocation with Security",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-08",
    "code": "DAY-08",
    "parkingCode": "P-19",
    "name": "Day parking P-19 — Block 34 Kiosk area",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Block 34 Kiosk area",
    "primaryBuildingCode": "B34",
    "servesBuildingCodes": [
      "B34"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "vendors",
    "rules": "Vendors of kiosks in that area. Kiosk-area vendor parking.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Vendors of kiosks in that area",
    "specialConditions": "Kiosk-area vendor parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "day-09",
    "code": "DAY-09",
    "parkingCode": "P-27",
    "name": "Day parking P-27 — Southern Gate",
    "category": "day",
    "categoryLabel": "Day parking",
    "location": "Southern Gate",
    "primaryBuildingCode": "B55",
    "servesBuildingCodes": [
      "B55",
      "B56",
      "B57",
      "B58"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "students",
    "rules": "Faculty, staff and Day Scholars of Blocks 55–58. All Day Scholar students can take out their vehicles only after 11:00 AM, according to the brochure.",
    "timings": "07:00–19:00 (general day-parking window)",
    "authorisedUsers": "Faculty, staff and Day Scholars of Blocks 55–58",
    "specialConditions": "All Day Scholar students can take out their vehicles only after 11:00 AM, according to the brochure",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "162",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-01",
    "code": "HST-01",
    "parkingCode": "P-1",
    "name": "Hostel parking P-1 — Main Gate 1-A",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Main Gate 1-A",
    "primaryBuildingCode": null,
    "servesBuildingCodes": [],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "restricted",
    "rules": "University official vehicles. Do not merge with Day Parking P-1; same ID appears in two category tables.",
    "timings": "24 hours (hostel parking category; this row is listed in hostel parking table)",
    "authorisedUsers": "University official vehicles",
    "specialConditions": "Do not merge with Day Parking P-1; same ID appears in two category tables",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-02",
    "code": "HST-02",
    "parkingCode": "P-8",
    "name": "Hostel parking P-8 — Outside GH-1",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Outside GH-1",
    "primaryBuildingCode": "GH1",
    "servesBuildingCodes": [
      "GH1"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "visitors",
    "rules": "Parents/guardians of hostel girls students. Parents/guardians parking.",
    "timings": "24 hours",
    "authorisedUsers": "Parents/guardians of hostel girls students",
    "specialConditions": "Parents/guardians parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-03",
    "code": "HST-03",
    "parkingCode": "P-12",
    "name": "Hostel parking P-12 — Outside GH-3",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Outside GH-3",
    "primaryBuildingCode": "GH3",
    "servesBuildingCodes": [
      "GH3"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "visitors",
    "rules": "Parents/guardians of hostel girls students. Parents/guardians parking.",
    "timings": "24 hours",
    "authorisedUsers": "Parents/guardians of hostel girls students",
    "specialConditions": "Parents/guardians parking",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-04",
    "code": "HST-04",
    "parkingCode": "P-14",
    "name": "Hostel parking P-14 — Outside GH-5 and GH-6",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Outside GH-5 and GH-6",
    "primaryBuildingCode": "GH5",
    "servesBuildingCodes": [
      "GH5",
      "GH6"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "visitors",
    "rules": "Parents/guardians of hostel girls students of GH-5 and GH-6; IVY School and Creche staff; faculty/staff dropping children; vendors of GH-5 and GH-6. Multiple authorised user groups listed.",
    "timings": "24 hours",
    "authorisedUsers": "Parents/guardians of hostel girls students of GH-5 and GH-6; IVY School and Creche staff; faculty/staff dropping children; vendors of GH-5 and GH-6",
    "specialConditions": "Multiple authorised user groups listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-05",
    "code": "HST-05",
    "parkingCode": "P-21",
    "name": "Hostel parking P-21 — Scrap Yard",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Scrap Yard",
    "primaryBuildingCode": "BH8",
    "servesBuildingCodes": [
      "BH8",
      "B41",
      "B42"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "residents",
    "rules": "Hostel students of BH-8 and Buildings 41–42; vehicles of staff/students using Sports Complex; BH-8 maintenance staff; Sector-3 security staff; vendors at rear of Buildings 41–43 and BH-8. Multiple authorised user groups listed.",
    "timings": "24 hours",
    "authorisedUsers": "Hostel students of BH-8 and Buildings 41–42; vehicles of staff/students using Sports Complex; BH-8 maintenance staff; Sector-3 security staff; vendors at rear of Buildings 41–43 and BH-8",
    "specialConditions": "Multiple authorised user groups listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-06",
    "code": "HST-06",
    "parkingCode": "P-23",
    "name": "Hostel parking P-23 — Block 41-D",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Block 41-D",
    "primaryBuildingCode": "B41",
    "servesBuildingCodes": [
      "B41"
    ],
    "vehicleTypes": [
      "not-specified"
    ],
    "accessScope": "residents",
    "rules": "2-wheelers: residential staff and faculty of Block 41-C and 41-D. 4-wheelers: first row reserved for official vehicles of Executive Deans, personal vehicles of Security Officials, and visitors of BH-1 and Block 41; remaining area for residential staff/faculty of Block 41 and students of BH-1 and Block 41 with 4-wheelers. Separate 2-wheeler and 4-wheeler eligibility; first row has special reservation.",
    "timings": "24 hours",
    "authorisedUsers": "2-wheelers: residential staff and faculty of Block 41-C and 41-D. 4-wheelers: first row reserved for official vehicles of Executive Deans, personal vehicles of Security Officials, and visitors of BH-1 and Block 41; remaining area for residential staff/faculty of Block 41 and students of BH-1 and Block 41 with 4-wheelers",
    "specialConditions": "Separate 2-wheeler and 4-wheeler eligibility; first row has special reservation",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-07",
    "code": "HST-07",
    "parkingCode": "P-24",
    "name": "Hostel parking P-24 — Within BH-1",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Within BH-1",
    "primaryBuildingCode": "BH1",
    "servesBuildingCodes": [
      "BH1"
    ],
    "vehicleTypes": [
      "two-wheeler"
    ],
    "accessScope": "residents",
    "rules": "Hostel students of BH-1; vendors of BH-1 and kiosks behind BH-1; BH-1 warden staff; BH-1 maintenance staff. 2-wheelers only as listed.",
    "timings": "24 hours",
    "authorisedUsers": "Hostel students of BH-1; vendors of BH-1 and kiosks behind BH-1; BH-1 warden staff; BH-1 maintenance staff",
    "specialConditions": "2-wheelers only as listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-08",
    "code": "HST-08",
    "parkingCode": "P-25",
    "name": "Hostel parking P-25 — BH-7",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "BH-7",
    "primaryBuildingCode": "BH7",
    "servesBuildingCodes": [
      "BH7"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "residents",
    "rules": "Warden staff; hostel students; mess and laundry staff/workers; laundry vans; BH-1 kiosk vendors near Nursery (wording retained from brochure). The source's authorised-user text includes 'BH-1' after laundry vans; confirm the intended association with Security.",
    "timings": "24 hours",
    "authorisedUsers": "Warden staff; hostel students; mess and laundry staff/workers; laundry vans; BH-1 kiosk vendors near Nursery (wording retained from brochure)",
    "specialConditions": "The source's authorised-user text includes 'BH-1' after laundry vans; confirm the intended association with Security",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-09",
    "code": "HST-09",
    "parkingCode": "P-26",
    "name": "Hostel parking P-26 — Opposite BH-4",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Opposite BH-4",
    "primaryBuildingCode": "BH4",
    "servesBuildingCodes": [
      "BH4"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "residents",
    "rules": "Warden staff; hostel students; mess staff; vendors and visitors of BH-2, BH-3 and BH-4. Multiple hostel groups listed.",
    "timings": "24 hours",
    "authorisedUsers": "Warden staff; hostel students; mess staff; vendors and visitors of BH-2, BH-3 and BH-4",
    "specialConditions": "Multiple hostel groups listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "hst-10",
    "code": "HST-10",
    "parkingCode": "P-28",
    "name": "Hostel parking P-28 — Rear side of BH-5 and BH-6",
    "category": "hostel",
    "categoryLabel": "Hostel parking",
    "location": "Rear side of BH-5 and BH-6",
    "primaryBuildingCode": "BH5",
    "servesBuildingCodes": [
      "BH5",
      "BH6"
    ],
    "vehicleTypes": [
      "two-wheeler",
      "four-wheeler"
    ],
    "accessScope": "residents",
    "rules": "Warden staff; hostel students; mess staff; vendors and visitors of BH-5 and BH-6. Multiple hostel groups listed.",
    "timings": "24 hours",
    "authorisedUsers": "Warden staff; hostel students; mess staff; vendors and visitors of BH-5 and BH-6",
    "specialConditions": "Multiple hostel groups listed",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "163",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "sup-01",
    "code": "SUP-01",
    "parkingCode": "P-18A",
    "name": "Staff route parking P-18A — Near Building 34",
    "category": "supplementary",
    "categoryLabel": "Supplementary",
    "location": "Near Building 34; on route from Main Gate 1-A to Mall Round About, then in front of Buildings 13 and 14 towards Main LPU Parking",
    "primaryBuildingCode": "B13",
    "servesBuildingCodes": [
      "B13",
      "B14",
      "B15",
      "B34"
    ],
    "vehicleTypes": [
      "not-specified"
    ],
    "accessScope": "staff",
    "rules": "Staff and others working in Buildings 13, 14 and 15. Listed in separate staff parking/route table; not counted in the brochure's 33 total.",
    "timings": "Not stated",
    "authorisedUsers": "Staff and others working in Buildings 13, 14 and 15",
    "specialConditions": "Listed in separate staff parking/route table; not counted in the brochure's 33 total",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "164",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  },
  {
    "id": "sup-02",
    "code": "SUP-02",
    "parkingCode": "P-18B",
    "name": "Staff route parking P-18B — Near Building 34",
    "category": "supplementary",
    "categoryLabel": "Supplementary",
    "location": "Near Building 34; route table associates it with the same Main Gate 1-A / Mall Round About / Buildings 13–14 route",
    "primaryBuildingCode": "B29",
    "servesBuildingCodes": [
      "B29",
      "B30",
      "B31",
      "B32",
      "B33",
      "B34",
      "B35",
      "B36"
    ],
    "vehicleTypes": [
      "not-specified"
    ],
    "accessScope": "staff",
    "rules": "Staff and others working in Buildings 29–36. Listed in separate staff parking/route table; not counted in the brochure's 33 total.",
    "timings": "Not stated",
    "authorisedUsers": "Staff and others working in Buildings 29–36",
    "specialConditions": "Listed in separate staff parking/route table; not counted in the brochure's 33 total",
    "latitude": null,
    "longitude": null,
    "coordinatesVerified": false,
    "isPublished": true,
    "availability": {
      "status": "unverified",
      "note": "Imported from the brochure. Live occupancy is not monitored at this location.",
      "updatedAt": null,
      "source": "Brochure import"
    },
    "sourcePage": "164",
    "sourceNote": "LPU Division of Security and Safety brochure, Chapter 4 (Traffic and Parking Management Within Campus)."
  }
];
