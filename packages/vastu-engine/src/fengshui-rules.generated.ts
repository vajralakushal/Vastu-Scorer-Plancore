/**
 * AUTO-GENERATED from fengshui-rules.md — DO NOT EDIT BY HAND.
 * Regenerate with: npm run generate:rules (workspace @vastu/engine)
 *
 * Source sha256: fed02dfb23647bb1ae4a869ccc51ce72299e75cb17ca5a201be27949db976734
 */

import type { RuleSpec } from './rules-schema.js';

export const FENGSHUI_RULES_SOURCE_SHA256 = 'fed02dfb23647bb1ae4a869ccc51ce72299e75cb17ca5a201be27949db976734';

export const FENGSHUI_RULES: readonly RuleSpec[] = [
  {
    "id": "FS-B1",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 8,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "overlap_penalty",
    "enabled": true,
    "params": {
      "center_name": "taiji (central palace)",
      "fatal_occupants": [
        "toilet",
        "staircase"
      ],
      "penalized_occupants": [
        "column",
        "kitchen",
        "storage_heavy"
      ],
      "zone": "C"
    },
    "subchecks": [],
    "title": "Tàijí center kept light and open"
  },
  {
    "id": "FS-B2",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 5,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "angle_graded",
    "enabled": true,
    "params": {
      "max_penalty_angle_deg": 45
    },
    "subchecks": [],
    "title": "Cardinal orientation"
  },
  {
    "id": "FS-C1",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 8,
    "appliesTo": "rooms[kitchen]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "S"
      ],
      "forbidden": [
        "NW",
        "C"
      ],
      "forbidden_is_fatal": true,
      "ideal": [
        "E",
        "SE"
      ]
    },
    "subchecks": [],
    "title": "Kitchen/stove in the E or SE; never the NW (\"fire burns the Heaven Gate\")"
  },
  {
    "id": "FS-C2",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 6,
    "appliesTo": "rooms[bedroom_master]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "W",
        "S"
      ],
      "forbidden": [
        "C"
      ],
      "forbidden_is_fatal": false,
      "ideal": [
        "NW",
        "SW"
      ]
    },
    "subchecks": [],
    "title": "Master bedroom in the SW (Kūn) or NW (Qián)"
  },
  {
    "id": "FS-C3",
    "system": "fengshui",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 7,
    "appliesTo": "rooms[toilet, bathroom]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "E",
        "NW"
      ],
      "forbidden": [
        "C"
      ],
      "forbidden_is_fatal": true,
      "ideal": [
        "N",
        "W"
      ]
    },
    "subchecks": [],
    "title": "Toilets/baths: never the center; keep from the wealth and fame palaces"
  },
  {
    "id": "FS-C4",
    "system": "fengshui",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 3,
    "appliesTo": "features[water_source]",
    "inputClass": "fixtures",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "E"
      ],
      "forbidden": [
        "S"
      ],
      "forbidden_is_fatal": false,
      "ideal": [
        "N",
        "SE"
      ]
    },
    "subchecks": [],
    "title": "Water features in the N (Kǎn) or SE (Xùn)"
  },
  {
    "id": "FS-C5",
    "system": "fengshui",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 3,
    "appliesTo": "rooms[bedroom_child, study]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "SE",
        "N"
      ],
      "forbidden": [],
      "ideal": [
        "E",
        "NE"
      ]
    },
    "subchecks": [],
    "title": "Children's/study rooms in the E (Zhèn, growth) or NE (Gèn, knowledge)"
  },
  {
    "id": "FS-D1",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 6,
    "appliesTo": "plans_with_two_exterior_doors",
    "inputClass": "fixtures",
    "scoring": "binary",
    "enabled": true,
    "params": {
      "predicate": "not collinear(main_entrance, rear_door, tol=0.5_pada)"
    },
    "subchecks": [],
    "title": "Front and back doors not aligned (chuān táng 穿堂)"
  },
  {
    "id": "FS-D2",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 5,
    "appliesTo": "features[main_entrance]",
    "inputClass": "fixtures",
    "scoring": "direction_preference",
    "enabled": true,
    "params": {
      "preference_order": [
        "S",
        "E",
        "N",
        "W"
      ],
      "scores": [
        1,
        0.7,
        0.5,
        0.3
      ]
    },
    "subchecks": [],
    "title": "Facing direction: S > E > N > W"
  },
  {
    "id": "FS-E1",
    "system": "fengshui",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 7,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "rectangularity_graded",
    "enabled": true,
    "params": {
      "aspect_ratio_soft_max": 2
    },
    "subchecks": [],
    "title": "Complete, regular footprint (no missing palaces)"
  },
  {
    "id": "FS-E2",
    "system": "fengshui",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 4,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "corner_deviation",
    "enabled": true,
    "params": {
      "favorable_extension": "NW",
      "penalized_extensions": [
        "SW",
        "SE",
        "NE"
      ],
      "worst_cut": "NW"
    },
    "subchecks": [],
    "title": "Missing-corner severity: NW cut worst"
  }
] as unknown as readonly RuleSpec[];
