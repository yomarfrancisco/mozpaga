/**
 * Recorded public output of the synthetic wide routing replay.
 * functions/src/engine/sandboxWideScenario.ts regenerates the same result.
 */

export const sandboxWideScenario = {
  "ok": true,
  "sandbox": true,
  "kind": "simulated_replay",
  "payment": "SANDBOX-WIDE",
  "paymentReference": "SANDBOX-WIDE",
  "liveExecution": false,
  "note": "Deterministic synthetic wide replay. The live belief filter and allocator ran on synthetic banks M1–M7 and S1–S8. Path scoring and the shortlist run in the sandbox. This is not live settlement and not a production bank instruction.",
  "first": {
    "eligible": 20103,
    "scored": 22400,
    "distinct": 11282,
    "regime": [
      0.5177,
      0.2872,
      0.195
    ],
    "short": [
      {
        "route": "M1-S8",
        "score": 0.6589,
        "chance": 0.7468,
        "room": 200000,
        "from": "MZ-h2-u7-bci-s3-cheque",
        "to": "ZA-h3-u6-tyme-s2-cheque",
        "rail": "eft",
        "amount": 150000
      },
      {
        "route": "M1-S2",
        "score": 0.6552,
        "chance": 0.7459,
        "room": 270000,
        "from": "MZ-h6-u1-bci-s3-transmission",
        "to": "ZA-h2-u2-capitec-s1-transmission",
        "rail": "eft",
        "amount": 200000
      },
      {
        "route": "M2-S6",
        "score": 0.6547,
        "chance": 0.7391,
        "room": 440000,
        "from": "MZ-h6-u6-bim-s3-cheque",
        "to": "ZA-h8-u2-investec-s2-cheque",
        "rail": "eft",
        "amount": 100000
      },
      {
        "route": "M2-S4",
        "score": 0.6423,
        "chance": 0.7312,
        "room": 380000,
        "from": "MZ-h5-u6-bim-s3-cheque",
        "to": "ZA-h3-u1-standard_za-s2-cheque",
        "rail": "eft",
        "amount": 150000
      },
      {
        "route": "M3-S4",
        "score": 0.6308,
        "chance": 0.7149,
        "room": 100000,
        "from": "MZ-h3-u3-fnb_mz-s3-cheque",
        "to": "ZA-h3-u1-standard_za-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M3-S5",
        "score": 0.6179,
        "chance": 0.6975,
        "room": 130000,
        "from": "MZ-h4-u10-fnb_mz-s2-cheque",
        "to": "ZA-h7-u6-nedbank-s3-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M4-S7",
        "score": 0.5826,
        "chance": 0.6577,
        "room": 480000,
        "from": "MZ-h6-u9-standard_mz-s2-cheque",
        "to": "ZA-h2-u9-discovery-s3-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M4-S5",
        "score": 0.5808,
        "chance": 0.6732,
        "room": 140000,
        "from": "MZ-h6-u7-standard_mz-s2-transmission",
        "to": "ZA-h7-u6-nedbank-s2-transmission",
        "rail": "eft",
        "amount": 0
      }
    ],
    "p": 0.2088,
    "probe": {
      "pathId": "M4-S7",
      "amount": 50000
    },
    "banks": {
      "M1": 0.7356,
      "M2": 0.7105,
      "M3": 0.6822,
      "M4": 0.6509,
      "M5": 0.5635,
      "M6": 0.5266,
      "M7": 0.3555
    },
    "count": 50388,
    "ok": 16820,
    "byParts": [
      {
        "parts": 2,
        "p": 0.1123,
        "split": {
          "M1-S2": 250000,
          "M2-S4": 350000
        }
      },
      {
        "parts": 3,
        "p": 0.2071,
        "split": {
          "M1-S8": 200000,
          "M1-S2": 200000,
          "M2-S4": 200000
        }
      },
      {
        "parts": 4,
        "p": 0.2088,
        "split": {
          "M1-S8": 150000,
          "M1-S2": 200000,
          "M2-S6": 100000,
          "M2-S4": 150000
        }
      },
      {
        "parts": 5,
        "p": 0.1855,
        "split": {
          "M1-S8": 150000,
          "M1-S2": 150000,
          "M2-S6": 100000,
          "M2-S4": 100000,
          "M3-S4": 100000
        }
      },
      {
        "parts": 6,
        "p": 0.1577,
        "split": {
          "M1-S8": 100000,
          "M1-S2": 100000,
          "M2-S6": 100000,
          "M2-S4": 100000,
          "M3-S4": 100000,
          "M3-S5": 100000
        }
      },
      {
        "parts": 7,
        "p": 0.1292,
        "split": {
          "M1-S8": 100000,
          "M1-S2": 100000,
          "M2-S6": 100000,
          "M2-S4": 100000,
          "M3-S4": 100000,
          "M3-S5": 50000,
          "M4-S7": 50000
        }
      },
      {
        "parts": 8,
        "p": 0.1031,
        "split": {
          "M1-S8": 100000,
          "M1-S2": 100000,
          "M2-S6": 100000,
          "M2-S4": 100000,
          "M3-S4": 50000,
          "M3-S5": 50000,
          "M4-S7": 50000,
          "M4-S5": 50000
        }
      }
    ],
    "hist": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      5,
      67,
      194,
      417,
      570,
      551,
      497,
      493,
      486,
      569,
      654,
      957,
      1102,
      1207,
      1415,
      1637,
      1567,
      1591,
      1490,
      1303,
      1057,
      874,
      579,
      406,
      195,
      135,
      61,
      24
    ],
    "shortBins": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      8
    ],
    "max": 0.6589
  },
  "declined": {
    "pathId": "M1-S8",
    "amount": 150000
  },
  "sameRouteBefore": 0.677,
  "sameRouteAfter": 0.1621,
  "withoutEvidence": {
    "eligible": 20103,
    "scored": 22400,
    "distinct": 11241,
    "regime": [
      0.5496,
      0.2908,
      0.1596
    ],
    "short": [
      {
        "route": "M1-S8",
        "score": 0.6616,
        "chance": 0.7498,
        "room": 200000,
        "from": "MZ-h2-u7-bci-s3-cheque",
        "to": "ZA-h3-u6-tyme-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M1-S3",
        "score": 0.6603,
        "chance": 0.7483,
        "room": 150000,
        "from": "MZ-h5-u4-bci-s3-cheque",
        "to": "ZA-h7-u3-absa_za-s2-cheque",
        "rail": "eft",
        "amount": 150000
      },
      {
        "route": "M2-S6",
        "score": 0.6573,
        "chance": 0.742,
        "room": 440000,
        "from": "MZ-h6-u6-bim-s3-cheque",
        "to": "ZA-h8-u2-investec-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M2-S4",
        "score": 0.6403,
        "chance": 0.729,
        "room": 380000,
        "from": "MZ-h5-u6-bim-s3-cheque",
        "to": "ZA-h3-u1-standard_za-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M3-S4",
        "score": 0.631,
        "chance": 0.7151,
        "room": 100000,
        "from": "MZ-h3-u3-fnb_mz-s3-cheque",
        "to": "ZA-h3-u1-standard_za-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M3-S5",
        "score": 0.63,
        "chance": 0.7112,
        "room": 130000,
        "from": "MZ-h4-u10-fnb_mz-s2-cheque",
        "to": "ZA-h7-u6-nedbank-s3-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M4-S8",
        "score": 0.6021,
        "chance": 0.685,
        "room": 630000,
        "from": "MZ-h7-u8-standard_mz-s3-transmission",
        "to": "ZA-h2-u6-tyme-s1-transmission",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M4-S7",
        "score": 0.59,
        "chance": 0.666,
        "room": 480000,
        "from": "MZ-h6-u9-standard_mz-s2-cheque",
        "to": "ZA-h2-u9-discovery-s3-cheque",
        "rail": "eft",
        "amount": 0
      }
    ],
    "p": 0.6807,
    "probe": {
      "pathId": "M4-S7",
      "amount": 50000
    },
    "banks": {
      "M1": 0.7383,
      "M2": 0.7131,
      "M3": 0.6898,
      "M4": 0.6629,
      "M5": 0.5838,
      "M6": 0.5448,
      "M7": 0.3864
    },
    "count": 120,
    "ok": 118,
    "byParts": [
      {
        "parts": 1,
        "p": 0.6807,
        "split": {
          "M1-S3": 150000
        }
      },
      {
        "parts": 2,
        "p": 0.5754,
        "split": {
          "M1-S8": 100000,
          "M1-S3": 50000
        }
      },
      {
        "parts": 3,
        "p": 0.4508,
        "split": {
          "M1-S3": 50000,
          "M2-S6": 50000,
          "M4-S7": 50000
        }
      }
    ]
  },
  "withEvidence": {
    "eligible": 20103,
    "scored": 22400,
    "distinct": 11191,
    "regime": [
      0.2225,
      0.35,
      0.4275
    ],
    "short": [
      {
        "route": "M1-S5",
        "score": 0.6297,
        "chance": 0.7327,
        "room": 140000,
        "from": "MZ-h3-u2-bci-s1-transmission",
        "to": "ZA-h5-u7-nedbank-s3-transmission",
        "rail": "eft",
        "amount": 100000
      },
      {
        "route": "M1-S2",
        "score": 0.6212,
        "chance": 0.7072,
        "room": 270000,
        "from": "MZ-h6-u1-bci-s3-transmission",
        "to": "ZA-h2-u2-capitec-s1-transmission",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M2-S6",
        "score": 0.6,
        "chance": 0.6774,
        "room": 440000,
        "from": "MZ-h6-u6-bim-s3-cheque",
        "to": "ZA-h8-u2-investec-s2-cheque",
        "rail": "eft",
        "amount": 50000
      },
      {
        "route": "M2-S4",
        "score": 0.5802,
        "chance": 0.6605,
        "room": 380000,
        "from": "MZ-h5-u6-bim-s3-cheque",
        "to": "ZA-h3-u1-standard_za-s2-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M3-S5",
        "score": 0.5749,
        "chance": 0.649,
        "room": 130000,
        "from": "MZ-h4-u10-fnb_mz-s2-cheque",
        "to": "ZA-h7-u6-nedbank-s3-cheque",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M3-S7",
        "score": 0.5087,
        "chance": 0.5791,
        "room": 150000,
        "from": "MZ-h8-u4-fnb_mz-s3-transmission",
        "to": "ZA-h5-u1-discovery-s1-transmission",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M5-S2",
        "score": 0.475,
        "chance": 0.5429,
        "room": 160000,
        "from": "MZ-h4-u9-moza-s2-transmission",
        "to": "ZA-h2-u2-capitec-s2-transmission",
        "rail": "eft",
        "amount": 0
      },
      {
        "route": "M5-S4",
        "score": 0.4597,
        "chance": 0.519,
        "room": 420000,
        "from": "MZ-h6-u7-moza-s1-transmission",
        "to": "ZA-h4-u6-standard_za-s3-transmission",
        "rail": "eft",
        "amount": 0
      }
    ],
    "p": 0.5622,
    "probe": {
      "pathId": "M2-S6",
      "amount": 50000
    },
    "banks": {
      "M1": 0.6551,
      "M2": 0.6239,
      "M3": 0.548,
      "M4": 0.4789,
      "M5": 0.3715,
      "M6": 0.283,
      "M7": 0.1797
    },
    "count": 120,
    "ok": 118,
    "byParts": [
      {
        "parts": 1,
        "p": 0.5255,
        "split": {
          "M2-S4": 150000
        }
      },
      {
        "parts": 2,
        "p": 0.5622,
        "split": {
          "M1-S5": 100000,
          "M2-S6": 50000
        }
      },
      {
        "parts": 3,
        "p": 0.445,
        "split": {
          "M1-S2": 50000,
          "M2-S6": 50000,
          "M2-S4": 50000
        }
      }
    ]
  }
} as const
