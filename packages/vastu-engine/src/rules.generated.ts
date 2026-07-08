/**
 * AUTO-GENERATED from vastu-rules.md — DO NOT EDIT BY HAND.
 * Regenerate with: npm run generate:rules (workspace @vastu/engine)
 *
 * Source sha256: da7bf7df90dd2dd2f8146cf050708a198ff5d4c4d5fa48d6779aecd381a89a2a
 */

import type { DoorPadaTable, RuleSpec } from './rules-schema.js';

export const RULES_SOURCE_SHA256 = 'da7bf7df90dd2dd2f8146cf050708a198ff5d4c4d5fa48d6779aecd381a89a2a';

export const RULES: readonly RuleSpec[] = [
  {
    "id": "VR-A1",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "C",
    "baseWeight": 5,
    "appliesTo": "plans_with_elevation",
    "inputClass": "surroundings",
    "scoring": "slope_direction_graded",
    "enabled": true,
    "params": {
      "ideal_downhill": [
        "NE",
        "N",
        "E"
      ],
      "worst_downhill": [
        "SW"
      ]
    },
    "subchecks": [],
    "title": "Ground slope toward N/NE/E"
  },
  {
    "id": "VR-A2",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 3,
    "appliesTo": "plans_with_surroundings",
    "inputClass": "surroundings",
    "scoring": "road_thrust_graded",
    "enabled": true,
    "params": {},
    "subchecks": [],
    "title": "Vīthī-śūla (road thrust / T-junction facing the plot)"
  },
  {
    "id": "VR-B1",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "V",
    "baseWeight": 9,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "overlap_penalty",
    "enabled": true,
    "params": {
      "fatal_occupants": [
        "toilet",
        "staircase"
      ],
      "penalized_occupants": [
        "wall",
        "column",
        "kitchen",
        "storage_heavy"
      ],
      "zone": "C"
    },
    "subchecks": [],
    "title": "Brahmasthāna kept open"
  },
  {
    "id": "VR-B2",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "V",
    "baseWeight": 6,
    "appliesTo": "plans_with_structural_elements",
    "inputClass": "fixtures",
    "scoring": "point_clearance_avg",
    "enabled": true,
    "params": {
      "clearance_radius": "0.25_pada",
      "points": "maha_marma_9"
    },
    "subchecks": [],
    "title": "Marma points unpierced"
  },
  {
    "id": "VR-B3",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "C",
    "baseWeight": 7,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "angle_graded",
    "enabled": true,
    "params": {
      "max_penalty_angle_deg": 45
    },
    "subchecks": [],
    "title": "Cardinal alignment"
  },
  {
    "id": "VR-C1",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 8,
    "appliesTo": "rooms[kitchen]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "NW"
      ],
      "forbidden": [
        "NE",
        "C"
      ],
      "forbidden_is_fatal": true,
      "ideal": [
        "SE"
      ]
    },
    "subchecks": [],
    "title": "Kitchen in the SE (āgneya)"
  },
  {
    "id": "VR-C10",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 3,
    "appliesTo": "rooms[bedroom_child, study]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "E",
        "N"
      ],
      "forbidden": [],
      "ideal": [
        "W",
        "NW"
      ]
    },
    "subchecks": [],
    "title": "Children's/study room in the W or NW (secondary: E)"
  },
  {
    "id": "VR-C11",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 2,
    "appliesTo": "rooms[bedroom_guest]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "W"
      ],
      "forbidden": [
        "SW"
      ],
      "ideal": [
        "NW"
      ]
    },
    "subchecks": [],
    "title": "Guest bedroom in the NW"
  },
  {
    "id": "VR-C12",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 3,
    "appliesTo": "features[safe, treasury]",
    "inputClass": "furniture",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "NE"
      ],
      "forbidden": [
        "S"
      ],
      "ideal": [
        "N"
      ]
    },
    "subchecks": [],
    "title": "Valuables/safe in the N (Kubera), opening northward"
  },
  {
    "id": "VR-C13",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 3,
    "appliesTo": "features[bed]",
    "inputClass": "furniture",
    "scoring": "sector_graded_orientation",
    "enabled": true,
    "params": {
      "acceptable_head": [
        "E",
        "W"
      ],
      "forbidden_head": [
        "N"
      ],
      "forbidden_is_fatal": true,
      "ideal_head": [
        "S"
      ]
    },
    "subchecks": [],
    "title": "Bed orientation: head toward S (or E); never toward N"
  },
  {
    "id": "VR-C2",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 7,
    "appliesTo": "rooms[bedroom_master]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "S",
        "W"
      ],
      "forbidden": [
        "NE"
      ],
      "forbidden_is_fatal": false,
      "ideal": [
        "SW"
      ]
    },
    "subchecks": [],
    "title": "Master bedroom in the SW (nairṛtya)"
  },
  {
    "id": "VR-C3",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 7,
    "appliesTo": "rooms[pooja]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "E",
        "N"
      ],
      "forbidden": [
        "SW",
        "S",
        "C"
      ],
      "forbidden_is_fatal": false,
      "ideal": [
        "NE"
      ]
    },
    "subchecks": [],
    "title": "Pūjā/prayer room in the NE (īśānya)"
  },
  {
    "id": "VR-C4",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 6,
    "appliesTo": "features[water_source]",
    "inputClass": "fixtures",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "N",
        "E"
      ],
      "forbidden": [
        "SE",
        "SW"
      ],
      "forbidden_is_fatal": false,
      "ideal": [
        "NE"
      ]
    },
    "subchecks": [],
    "title": "Water source/storage in the NE"
  },
  {
    "id": "VR-C5",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 8,
    "appliesTo": "rooms[toilet, bathroom]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "W",
        "S"
      ],
      "forbidden": [
        "NE",
        "C"
      ],
      "forbidden_is_fatal": true,
      "ideal": [
        "NW"
      ]
    },
    "subchecks": [],
    "title": "Toilets never in the NE or center"
  },
  {
    "id": "VR-C6",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 5,
    "appliesTo": "features[staircase]",
    "inputClass": "fixtures",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "SE",
        "NW"
      ],
      "forbidden": [
        "NE",
        "C"
      ],
      "forbidden_is_fatal": true,
      "ideal": [
        "SW",
        "S",
        "W"
      ]
    },
    "subchecks": [
      {
        "id": "VR-C6a",
        "baseWeight": 1,
        "scoring": "binary",
        "predicate": "stair_rotation == clockwise"
      }
    ],
    "title": "Staircase in the S/W/SW, never NE or center"
  },
  {
    "id": "VR-C7",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 4,
    "appliesTo": "rooms[living]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "NW"
      ],
      "forbidden": [],
      "ideal": [
        "N",
        "NE",
        "E"
      ]
    },
    "subchecks": [],
    "title": "Living/reception room in the N/E/NE"
  },
  {
    "id": "VR-C8",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 2,
    "appliesTo": "rooms[dining]",
    "inputClass": "structural",
    "scoring": "sector_graded",
    "enabled": true,
    "params": {
      "acceptable": [
        "E",
        "SE"
      ],
      "forbidden": [],
      "ideal": [
        "W"
      ]
    },
    "subchecks": [],
    "title": "Dining room in the W (secondary: E, SE-adjacent to kitchen)"
  },
  {
    "id": "VR-C9",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 6,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "density_gradient",
    "enabled": true,
    "params": {
      "heavy_quadrant": "SW",
      "light_quadrant": "NE"
    },
    "subchecks": [],
    "title": "Mass gradient: heavy toward SW, light/open toward NE"
  },
  {
    "id": "VR-D1a",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "C",
    "baseWeight": 8,
    "appliesTo": "features[main_entrance]",
    "inputClass": "fixtures",
    "scoring": "pada_table_lookup",
    "enabled": true,
    "params": {
      "table": "door_padas"
    },
    "subchecks": [],
    "title": "Main entrance placement"
  },
  {
    "id": "VR-D1b",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 4,
    "appliesTo": "features[main_entrance]",
    "inputClass": "fixtures",
    "scoring": "direction_preference",
    "enabled": true,
    "params": {
      "preference_order": [
        "N",
        "E",
        "W",
        "S"
      ],
      "scores": [
        1,
        1,
        0.5,
        0.2
      ]
    },
    "subchecks": [],
    "title": "Main entrance placement"
  },
  {
    "id": "VR-D2",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 2,
    "appliesTo": "plans_with_two_exterior_doors",
    "inputClass": "fixtures",
    "scoring": "binary",
    "enabled": true,
    "params": {
      "predicate": "not collinear(main_entrance, rear_door, tol=0.5_pada)"
    },
    "subchecks": [],
    "title": "Main door not axially aligned with rear door"
  },
  {
    "id": "VR-D3",
    "system": "vastu",
    "tier": 2,
    "citationFlag": "A",
    "baseWeight": 5,
    "appliesTo": "plans_with_openings",
    "inputClass": "fixtures",
    "scoring": "aperture_ratio_graded",
    "enabled": true,
    "params": {
      "favored_walls": [
        "N",
        "E"
      ]
    },
    "subchecks": [],
    "title": "Openness asymmetry: more openings/open floor area toward N and E"
  },
  {
    "id": "VR-E1",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "C",
    "baseWeight": 8,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "rectangularity_graded",
    "enabled": true,
    "params": {
      "aspect_ratio_soft_max": 2
    },
    "subchecks": [],
    "title": "Regular footprint"
  },
  {
    "id": "VR-E2",
    "system": "vastu",
    "tier": 3,
    "citationFlag": "T",
    "baseWeight": 7,
    "appliesTo": "all_plans",
    "inputClass": "structural",
    "scoring": "corner_deviation",
    "enabled": true,
    "params": {
      "favorable_extension": "NE",
      "penalized_extensions": [
        "SW",
        "SE",
        "NW"
      ],
      "worst_cut": "NE"
    },
    "subchecks": [],
    "title": "Corner integrity: NE cut is severe; extensions except NE penalized"
  },
  {
    "id": "VR-E3",
    "system": "vastu",
    "tier": 1,
    "citationFlag": "C",
    "baseWeight": 6,
    "appliesTo": "plans_with_real_dimensions",
    "inputClass": "dimensions",
    "scoring": "ayadi_modular",
    "enabled": false,
    "params": {},
    "subchecks": [],
    "title": "Āyādi proportion system (documented; not scored in MVP)"
  }
] as unknown as readonly RuleSpec[];

export const DOOR_PADAS: DoorPadaTable = {
  "E": {
    "auspicious": [
      "indra",
      "jayanta"
    ],
    "inauspicious_examples": [
      "surya_adjacent_extremes"
    ]
  },
  "N": {
    "auspicious": [
      "bhallata",
      "soma"
    ],
    "inauspicious_examples": []
  },
  "W": {
    "auspicious": [
      "pushpadanta",
      "varuna"
    ],
    "inauspicious_examples": []
  },
  "S": {
    "auspicious": [
      "vitatha_adjacent",
      "grihakshata"
    ],
    "inauspicious_examples": []
  },
  "verification": "A"
} as unknown as DoorPadaTable;
