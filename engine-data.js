// 자동 생성 파일: music-engine(engine/genres.py, prompt/nl_to_params.py)의 장르 프리셋과
// 말귀 해석 규칙 표를 그대로 옮겨 담았습니다. 손으로 고치지 말고 tools/dump_data.py로 다시 만드세요.
export const DATA = {
 "genres": {
  "lofi": {
   "title": "로파이 (lofi)",
   "summary": "비 오는 창가, 따뜻한 일렉피아노와 스윙 드럼.",
   "default_key": "F",
   "default_bpm": 78,
   "swing": 0.085,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "Imaj7",
     "vi7",
     "ii7",
     "V7"
    ],
    "A": [
     "Imaj7",
     "vi7",
     "ii7",
     "V7"
    ],
    "B": [
     "IVmaj7",
     "V7",
     "iii7",
     "vi7"
    ],
    "C": [
     "vi7",
     "IVmaj7",
     "ii7",
     "V7"
    ],
    "outro": [
     "IVmaj7",
     "iii7",
     "ii7",
     "Imaj7"
    ]
   },
   "alt_progressions": {
    "A": [
     "Imaj7",
     "iii7",
     "IVmaj7",
     "V7"
    ],
    "B": [
     "IVmaj7",
     "iii7",
     "ii7",
     "V7"
    ],
    "C": [
     "ii7",
     "V7",
     "Imaj7",
     "vi7"
    ]
   },
   "melody": {
    "instrument": "lead_soft",
    "program": 73,
    "track": "Lead (Flute)",
    "center": 75,
    "range": [
     69,
     84
    ],
    "velocity": 78,
    "gain": 0.42,
    "pan": 0.18,
    "reverb": 0.34,
    "delay": 0.16,
    "delay_beats": 0.75,
    "gate": 0.92,
    "rhythms": {
     "A": [
      [
       [
        0,
        1.0
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        1.0
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.5
       ],
       [
        12.0,
        1.0
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0.5,
        1.0
       ],
       [
        2.0,
        1.5
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        6.0,
        2.0
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.5,
        1.5
       ],
       [
        12.0,
        1.0
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        0.5
       ],
       [
        11.5,
        0.5
       ],
       [
        12.0,
        1.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        9.0,
        1.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.0
       ],
       [
        14.5,
        1.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "epiano",
    "program": 4,
    "track": "Electric Piano",
    "velocity": 62,
    "accent": 6,
    "gate": 0.94,
    "voicing": [
     50,
     67
    ],
    "gain": 0.95,
    "pan": -0.12,
    "reverb": 0.24,
    "delay": 0.0,
    "lowpass": 5200,
    "patterns": {
     "intro": [
      [
       0.0,
       2.5
      ]
     ],
     "A": [
      [
       0.0,
       1.75
      ],
      [
       2.5,
       1.25
      ]
     ],
     "B": [
      [
       0.0,
       1.25
      ],
      [
       1.5,
       0.75
      ],
      [
       2.5,
       1.25
      ]
     ],
     "C": [
      [
       0.0,
       3.0
      ]
     ],
     "outro": [
      [
       0.0,
       3.0
      ]
     ]
    }
   },
   "arp": {
    "instrument": "pluck_soft",
    "program": 11,
    "track": "Arpeggio (Bells)",
    "velocity": 56,
    "accent": 6,
    "gate": 0.8,
    "octave_shift": 12,
    "gain": 0.3,
    "pan": -0.28,
    "reverb": 0.36,
    "delay": 0.22,
    "delay_beats": 0.75,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     },
     "B": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       2,
       3,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 55,
    "gain": 0.21,
    "pan": 0.0,
    "reverb": 0.38,
    "delay": 0.0,
    "lowpass": 2400,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_round",
    "program": 33,
    "track": "Bass",
    "velocity": 96,
    "accent": 6,
    "gate": 0.95,
    "gain": 0.52,
    "pan": 0.0,
    "reverb": 0.03,
    "delay": 0.0,
    "lowpass": 950,
    "patterns": {
     "intro": [
      [
       0.0,
       3.5,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       1.5,
       0.75,
       "root"
      ],
      [
       2.5,
       1.0,
       "fifth"
      ],
      [
       3.5,
       0.5,
       "root"
      ]
     ],
     "B": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "octave"
      ],
      [
       2.5,
       0.75,
       "fifth"
      ],
      [
       3.25,
       0.75,
       "root"
      ]
     ],
     "C": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "fifth"
      ]
     ],
     "outro": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "lofi",
    "track": "Drums",
    "gain": 0.58,
    "reverb": 0.1,
    "delay": 0.0,
    "fills": "lofi",
    "crash": false,
    "velocities": {
     "kick": 106,
     "snare": 92,
     "rim": 64,
     "hat": 70,
     "ohat": 62,
     "ride": 70,
     "tom": 88
    },
    "patterns": {
     "intro": {
      "kick": "x...............",
      "hat": "o.o.o.o.o.o.o.o."
     },
     "A": {
      "kick": "X.....x...x.....",
      "snare": "....X.......X...",
      "hat": "X.o.x.o.X.o.x.o."
     },
     "B": {
      "kick": "X.....x.x.x.....",
      "snare": "....X.......X...",
      "hat": "X.o.x.o.X.o.x.o.",
      "ohat": "..............o."
     },
     "C": {
      "kick": "X.......x.......",
      "rim": "........X.......",
      "hat": "o.o.o.o.o.o.o.o."
     },
     "outro": {
      "kick": "X.......x.......",
      "rim": "....o.......o...",
      "hat": "o.o.o.o.o.o.o.o."
     }
    }
   },
   "mix": {
    "master_lowpass": 7500,
    "master_highpass": 35,
    "reverb_seconds": 1.7,
    "reverb_damp": 4800,
    "tail_seconds": 2.4,
    "fade_in": 1.2,
    "fade_out": 3.2,
    "vinyl": 0.016,
    "target_peak_db": -1.0
   }
  },
  "ambient": {
   "title": "앰비언트 (ambient)",
   "summary": "밤, 잔잔한 패드와 피아노. 여백 많은 앰비언트.",
   "default_key": "D",
   "default_bpm": 62,
   "swing": 0.0,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "Imaj9",
     "IVmaj9",
     "vi9",
     "Vadd9"
    ],
    "A": [
     "Imaj9",
     "IVmaj9",
     "vi9",
     "Vadd9"
    ],
    "B": [
     "vi9",
     "IVmaj9",
     "ii9",
     "Vadd9"
    ],
    "C": [
     "IVmaj9",
     "ii9",
     "Vadd9",
     "Imaj9"
    ],
    "outro": [
     "vi9",
     "IVmaj9",
     "Imaj9",
     "Imaj9"
    ]
   },
   "alt_progressions": {
    "A": [
     "Imaj9",
     "vi9",
     "IVmaj9",
     "ii9"
    ],
    "B": [
     "IVmaj9",
     "Vadd9",
     "Imaj9",
     "vi9"
    ],
    "C": [
     "vi9",
     "ii9",
     "Vadd9",
     "Imaj9"
    ]
   },
   "melody": {
    "instrument": "lead_piano",
    "program": 0,
    "track": "Piano Lead",
    "center": 76,
    "range": [
     69,
     84
    ],
    "velocity": 64,
    "gain": 0.99,
    "pan": 0.12,
    "reverb": 0.48,
    "delay": 0.28,
    "delay_beats": 1.0,
    "gate": 0.98,
    "rhythms": {
     "A": [
      [
       [
        0,
        3.0
       ],
       [
        4.0,
        2.0
       ],
       [
        6.5,
        1.5
       ],
       [
        8.0,
        3.0
       ],
       [
        12.0,
        4.0
       ]
      ],
      [
       [
        0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        4.0,
        3.5
       ],
       [
        8.0,
        1.0
       ],
       [
        9.0,
        2.0
       ],
       [
        12.0,
        4.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        1.5
       ],
       [
        1.5,
        1.5
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        8.0,
        1.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        2.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        3.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        4.0
       ],
       [
        5.0,
        3.0
       ],
       [
        9.0,
        2.5
       ],
       [
        12.0,
        4.0
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "lead_piano",
    "program": 0,
    "track": "Soft Piano Chords",
    "velocity": 44,
    "accent": 4,
    "gate": 0.98,
    "voicing": [
     50,
     67
    ],
    "gain": 0.62,
    "pan": 0.05,
    "reverb": 0.5,
    "delay": 0.0,
    "lowpass": 6500,
    "patterns": {
     "intro": [
      [
       0.0,
       3.9
      ]
     ],
     "A": [
      [
       0.0,
       3.9
      ]
     ],
     "B": [
      [
       0.0,
       2.5
      ],
      [
       2.5,
       1.4
      ]
     ],
     "C": [
      [
       0.0,
       3.9
      ]
     ],
     "outro": [
      [
       0.0,
       3.9
      ]
     ]
    }
   },
   "arp": {
    "instrument": "pluck_soft",
    "program": 11,
    "track": "Arpeggio (Bells)",
    "velocity": 52,
    "accent": 6,
    "gate": 0.9,
    "octave_shift": 12,
    "gain": 0.44,
    "pan": -0.22,
    "reverb": 0.55,
    "delay": 0.35,
    "delay_beats": 1.0,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       null,
       2,
       null,
       1,
       null,
       3
      ]
     },
     "A": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     },
     "B": {
      "step": 0.5,
      "shape": [
       0,
       2,
       null,
       1,
       3,
       null,
       2,
       4
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       null,
       1,
       null,
       3,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 70,
    "gain": 0.34,
    "pan": 0.0,
    "reverb": 0.48,
    "delay": 0.0,
    "lowpass": 4800,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_sub",
    "program": 38,
    "track": "Sub Bass",
    "velocity": 78,
    "accent": 2,
    "gate": 0.97,
    "gain": 0.42,
    "pan": 0.0,
    "reverb": 0.05,
    "delay": 0.0,
    "lowpass": 280,
    "patterns": {
     "intro": [
      [
       0.0,
       4.0,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       4.0,
       "root"
      ]
     ],
     "B": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "fifth"
      ]
     ],
     "C": [
      [
       0.0,
       4.0,
       "root"
      ]
     ],
     "outro": [
      [
       0.0,
       4.0,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "ambient",
    "track": "Soft Percussion",
    "gain": 0.33,
    "reverb": 0.3,
    "delay": 0.0,
    "fills": null,
    "crash": false,
    "velocities": {
     "pulse": 82,
     "kick": 78,
     "rim": 46,
     "shaker": 46,
     "hat": 44,
     "ohat": 40
    },
    "patterns": {
     "intro": {
      "pulse": "X..............."
     },
     "A": {
      "pulse": "X...............",
      "shaker": "....o.......o..."
     },
     "B": {
      "kick": "X.......x.......",
      "shaker": "..o...o...o...o.",
      "rim": "........o......."
     },
     "C": {
      "pulse": "X...............",
      "shaker": "..........o....."
     },
     "outro": {
      "pulse": "X..............."
     }
    }
   },
   "mix": {
    "master_lowpass": 16000,
    "master_highpass": 26,
    "reverb_seconds": 3.6,
    "reverb_damp": 7000,
    "tail_seconds": 3.5,
    "fade_in": 2.0,
    "fade_out": 4.0,
    "vinyl": 0.0,
    "air_db": 4.0,
    "air_fc": 2200.0,
    "target_peak_db": -1.0
   }
  },
  "citypop": {
   "title": "시티팝 (citypop)",
   "summary": "반짝이는 80년대 시티팝. 일렉피아노 컴핑, 쫀득한 베이스, 또렷한 드럼.",
   "default_key": "E",
   "default_bpm": 108,
   "swing": 0.0,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "IVmaj7",
     "V7",
     "iii7",
     "vi7"
    ],
    "A": [
     "IVmaj7",
     "V7",
     "iii7",
     "vi7",
     "ii7",
     "V7",
     "Imaj7",
     "Imaj7"
    ],
    "B": [
     "ii7",
     "V7",
     "iii7",
     "vi7",
     "IVmaj7",
     "V7",
     "Imaj7",
     "Imaj7"
    ],
    "C": [
     "vi7",
     "ii7",
     "V7",
     "Imaj7"
    ],
    "outro": [
     "IVmaj7",
     "V7",
     "iii7",
     "Imaj7"
    ]
   },
   "alt_progressions": {
    "A": [
     "IVmaj7",
     "iii7",
     "ii7",
     "V7",
     "Imaj7",
     "vi7",
     "IVmaj7",
     "V7"
    ],
    "B": [
     "IVmaj7",
     "V7",
     "Imaj7",
     "vi7",
     "ii7",
     "V7",
     "Imaj7",
     "Imaj7"
    ],
    "C": [
     "IVmaj7",
     "V7",
     "iii7",
     "vi7"
    ]
   },
   "melody": {
    "instrument": "lead_synth",
    "program": 81,
    "track": "Lead Synth",
    "center": 76,
    "range": [
     69,
     84
    ],
    "velocity": 84,
    "gain": 0.8,
    "pan": 0.05,
    "reverb": 0.24,
    "delay": 0.14,
    "delay_beats": 0.75,
    "gate": 0.9,
    "rhythms": {
     "A": [
      [
       [
        0,
        0.75
       ],
       [
        0.75,
        0.25
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.0
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        0.75
       ],
       [
        5.75,
        0.25
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        1.0
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        0.5
       ],
       [
        11.5,
        0.5
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.5
       ],
       [
        7.5,
        0.5
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        1.0
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.0
       ],
       [
        3.0,
        0.5
       ],
       [
        3.5,
        0.5
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        0.75
       ],
       [
        9.75,
        0.25
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        1.5
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        8.0,
        1.5
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.0
       ],
       [
        14.0,
        2.0
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "epiano",
    "program": 4,
    "track": "Electric Piano",
    "velocity": 72,
    "accent": 8,
    "gate": 0.9,
    "voicing": [
     50,
     67
    ],
    "gain": 0.87,
    "pan": -0.14,
    "reverb": 0.18,
    "delay": 0.0,
    "lowpass": 6000,
    "patterns": {
     "intro": [
      [
       0.0,
       2.0
      ],
      [
       2.5,
       1.25
      ]
     ],
     "A": [
      [
       0.0,
       0.75
      ],
      [
       1.5,
       0.5
      ],
      [
       2.0,
       1.0
      ],
      [
       3.25,
       0.5
      ]
     ],
     "B": [
      [
       0.0,
       0.75
      ],
      [
       1.5,
       0.5
      ],
      [
       2.5,
       0.5
      ],
      [
       3.0,
       0.75
      ]
     ],
     "C": [
      [
       0.0,
       1.5
      ],
      [
       2.0,
       1.5
      ]
     ],
     "outro": [
      [
       0.0,
       2.5
      ],
      [
       3.0,
       0.75
      ]
     ]
    }
   },
   "arp": {
    "instrument": "guitar_pluck",
    "program": 27,
    "track": "Guitar Arp",
    "velocity": 62,
    "accent": 8,
    "gate": 0.85,
    "octave_shift": 12,
    "gain": 0.5,
    "pan": 0.28,
    "reverb": 0.26,
    "delay": 0.16,
    "delay_beats": 0.5,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     },
     "B": {
      "step": 0.25,
      "shape": [
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       1,
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       2,
       1,
       3,
       2,
       4,
       3,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 55,
    "gain": 0.24,
    "pan": 0.0,
    "reverb": 0.32,
    "delay": 0.0,
    "lowpass": 3000,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_finger",
    "program": 33,
    "track": "Bass",
    "velocity": 100,
    "accent": 6,
    "gate": 0.9,
    "gain": 0.68,
    "pan": 0.0,
    "reverb": 0.02,
    "delay": 0.0,
    "lowpass": 1400,
    "patterns": {
     "intro": [
      [
       0.0,
       3.0,
       "root"
      ],
      [
       3.0,
       0.5,
       "octave"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "A": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.75,
       0.25,
       "root"
      ],
      [
       1.0,
       0.5,
       "octave"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "root"
      ],
      [
       2.5,
       0.25,
       "fifth"
      ],
      [
       2.75,
       0.25,
       "root"
      ],
      [
       3.0,
       0.5,
       "octave"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "B": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.5,
       0.25,
       "root"
      ],
      [
       0.75,
       0.25,
       "root"
      ],
      [
       1.0,
       0.5,
       "octave"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "root"
      ],
      [
       2.5,
       0.5,
       "octave"
      ],
      [
       3.0,
       0.25,
       "fifth"
      ],
      [
       3.25,
       0.25,
       "root"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "C": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "octave"
      ],
      [
       2.5,
       0.5,
       "fifth"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "outro": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       2.0,
       1.5,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "citypop",
    "track": "Drums",
    "gain": 0.6,
    "reverb": 0.1,
    "delay": 0.0,
    "fills": "citypop",
    "crash": true,
    "velocities": {
     "kick": 112,
     "snare": 100,
     "rim": 65,
     "clap": 72,
     "hat": 74,
     "ohat": 62,
     "ride": 70,
     "crash": 86,
     "tom": 92
    },
    "patterns": {
     "intro": {
      "kick": "X...............",
      "hat": "o.o.o.o.o.o.o.o."
     },
     "A": {
      "kick": "X.......X..x....",
      "snare": "....X.......X...",
      "hat": "X.x.x.x.X.x.x.x.",
      "ohat": "......o.......o."
     },
     "B": {
      "kick": "X..x....X.x..x..",
      "snare": "....X.......X...",
      "clap": "....x.......x...",
      "hat": "X.x.x.x.X.x.x.x.",
      "ohat": "......o.......o."
     },
     "C": {
      "kick": "X.......x.......",
      "snare": "........X.......",
      "ride": "x.x.x.x.x.x.x.x."
     },
     "outro": {
      "kick": "X...............",
      "snare": "....o.......o...",
      "hat": "o.o.o.o.o.o.o.o."
     }
    }
   },
   "mix": {
    "master_lowpass": 16000,
    "master_highpass": 28,
    "reverb_seconds": 1.8,
    "reverb_damp": 6500,
    "tail_seconds": 2.2,
    "fade_in": 0.8,
    "fade_out": 3.0,
    "vinyl": 0.0,
    "target_peak_db": -1.0
   }
  },
  "jazz": {
   "title": "재즈 (jazz)",
   "summary": "스윙 재즈 콤보. 워킹 베이스, 일렉피아노 컴핑, 비브라폰 리드.",
   "default_key": "Bb",
   "default_bpm": 112,
   "swing": 0.13,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "ii7",
     "V7",
     "Imaj7",
     "vi7"
    ],
    "A": [
     "ii7",
     "V7",
     "Imaj7",
     "vi7",
     "iii7",
     "vi7",
     "ii7",
     "V7"
    ],
    "B": [
     "IVmaj7",
     "iii7",
     "ii7",
     "V7",
     "Imaj7",
     "vi7",
     "ii7",
     "V7"
    ],
    "C": [
     "vi7",
     "ii7",
     "V7",
     "Imaj7"
    ],
    "outro": [
     "ii7",
     "V7",
     "Imaj7",
     "Imaj7"
    ]
   },
   "alt_progressions": {
    "A": [
     "iii7",
     "vi7",
     "ii7",
     "V7",
     "Imaj7",
     "vi7",
     "ii7",
     "V7"
    ],
    "B": [
     "IVmaj7",
     "iii7",
     "ii7",
     "V7",
     "iii7",
     "vi7",
     "ii7",
     "V7"
    ],
    "C": [
     "IVmaj7",
     "iii7",
     "ii7",
     "V7"
    ]
   },
   "melody": {
    "instrument": "vibes",
    "program": 11,
    "track": "Lead (Vibes)",
    "center": 75,
    "range": [
     69,
     84
    ],
    "velocity": 76,
    "gain": 0.55,
    "pan": 0.15,
    "reverb": 0.32,
    "delay": 0.14,
    "delay_beats": 0.75,
    "gate": 0.92,
    "rhythms": {
     "A": [
      [
       [
        0,
        0.75
       ],
       [
        0.75,
        0.25
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.0
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.75
       ],
       [
        8.75,
        0.25
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0,
        1.0
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.5
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        8.0,
        0.75
       ],
       [
        8.75,
        0.25
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        1.0
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.75
       ],
       [
        10.75,
        0.25
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        0.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        9.0,
        1.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "epiano",
    "program": 4,
    "track": "Electric Piano",
    "velocity": 64,
    "accent": 6,
    "gate": 0.9,
    "voicing": [
     50,
     67
    ],
    "gain": 0.72,
    "pan": -0.12,
    "reverb": 0.22,
    "delay": 0.0,
    "lowpass": 5200,
    "patterns": {
     "intro": [
      [
       0.0,
       1.5
      ],
      [
       2.5,
       1.25
      ]
     ],
     "A": [
      [
       0.0,
       1.0
      ],
      [
       1.5,
       0.75
      ],
      [
       2.5,
       1.0
      ]
     ],
     "B": [
      [
       0.0,
       0.75
      ],
      [
       1.5,
       0.5
      ],
      [
       2.5,
       0.75
      ],
      [
       3.5,
       0.5
      ]
     ],
     "C": [
      [
       0.0,
       2.0
      ],
      [
       2.5,
       1.25
      ]
     ],
     "outro": [
      [
       0.0,
       1.5
      ],
      [
       2.5,
       1.25
      ]
     ]
    }
   },
   "arp": {
    "instrument": "guitar_pluck",
    "program": 26,
    "track": "Jazz Guitar",
    "velocity": 56,
    "accent": 6,
    "gate": 0.85,
    "octave_shift": 12,
    "gain": 0.95,
    "pan": 0.25,
    "reverb": 0.26,
    "delay": 0.0,
    "delay_beats": 1.0,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     },
     "B": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       null,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       null,
       1,
       null,
       3,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 46,
    "gain": 0.2,
    "pan": 0.0,
    "reverb": 0.36,
    "delay": 0.0,
    "lowpass": 2400,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_round",
    "program": 32,
    "track": "Walking Bass",
    "velocity": 92,
    "accent": 6,
    "gate": 0.9,
    "gain": 0.56,
    "pan": 0.0,
    "reverb": 0.03,
    "delay": 0.0,
    "lowpass": 1200,
    "patterns": {
     "intro": [
      [
       0.0,
       1.0,
       "root"
      ],
      [
       1.0,
       1.0,
       "fifth"
      ],
      [
       2.0,
       1.0,
       "root"
      ],
      [
       3.0,
       1.0,
       "approach"
      ]
     ],
     "A": [
      [
       0.0,
       1.0,
       "root"
      ],
      [
       1.0,
       1.0,
       "third"
      ],
      [
       2.0,
       1.0,
       "fifth"
      ],
      [
       3.0,
       1.0,
       "approach"
      ]
     ],
     "B": [
      [
       0.0,
       1.0,
       "root"
      ],
      [
       1.0,
       1.0,
       "fifth"
      ],
      [
       2.0,
       1.0,
       "third"
      ],
      [
       3.0,
       1.0,
       "approach"
      ]
     ],
     "C": [
      [
       0.0,
       1.0,
       "root"
      ],
      [
       1.0,
       1.0,
       "third"
      ],
      [
       2.0,
       1.0,
       "fifth"
      ],
      [
       3.0,
       1.0,
       "approach"
      ]
     ],
     "outro": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "fifth"
      ]
     ]
    }
   },
   "drums": {
    "kit": "jazz",
    "track": "Drums",
    "gain": 0.58,
    "reverb": 0.14,
    "delay": 0.0,
    "fills": "jazz",
    "crash": false,
    "velocities": {
     "kick": 78,
     "snare": 64,
     "rim": 62,
     "hat": 58,
     "ride": 74,
     "ohat": 50,
     "tom": 76
    },
    "patterns": {
     "intro": {
      "ride": "X.x.x.x.X.x.x.x.",
      "hat": "....o.......o..."
     },
     "A": {
      "ride": "X.x.x.x.X.x.x.x.",
      "hat": "....o.......o...",
      "kick": "X.......o......."
     },
     "B": {
      "ride": "X.x.x.x.X.x.x.x.",
      "hat": "....o.......o...",
      "kick": "X...o...x.......",
      "rim": "....o.......o..."
     },
     "C": {
      "ride": "x.x.x.x.x.x.x.x.",
      "hat": "....o.......o...",
      "kick": "X.......x......."
     },
     "outro": {
      "ride": "X.x.x.x.X.x.x.x.",
      "hat": "....o.......o...",
      "kick": "X.......x......."
     }
    }
   },
   "mix": {
    "master_lowpass": 12000,
    "master_highpass": 30,
    "reverb_seconds": 1.9,
    "reverb_damp": 5200,
    "tail_seconds": 2.4,
    "fade_in": 0.8,
    "fade_out": 3.0,
    "vinyl": 0.0,
    "target_peak_db": -1.0
   }
  },
  "synthwave": {
   "title": "신스웨이브 (synthwave)",
   "summary": "80년대 네온 신스. 펄럭이는 신스 패드와 아르페지오, 묵직한 신스 베이스.",
   "default_key": "Am",
   "default_bpm": 100,
   "swing": 0.0,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "i7",
     "VImaj7",
     "IIImaj7",
     "VII"
    ],
    "A": [
     "i7",
     "VImaj7",
     "IIImaj7",
     "VII",
     "i7",
     "VImaj7",
     "iv7",
     "VII"
    ],
    "B": [
     "VImaj7",
     "VII",
     "i7",
     "i7",
     "VImaj7",
     "VII",
     "IIImaj7",
     "VII"
    ],
    "C": [
     "iv7",
     "VImaj7",
     "IIImaj7",
     "VII"
    ],
    "outro": [
     "VImaj7",
     "VII",
     "iv7",
     "i7"
    ]
   },
   "alt_progressions": {
    "A": [
     "i7",
     "IIImaj7",
     "VImaj7",
     "VII",
     "i7",
     "VImaj7",
     "iv7",
     "VII"
    ],
    "B": [
     "IIImaj7",
     "VII",
     "iv7",
     "i7",
     "VImaj7",
     "VII",
     "i7",
     "i7"
    ],
    "C": [
     "VImaj7",
     "iv7",
     "VII",
     "i7"
    ]
   },
   "melody": {
    "instrument": "lead_synth",
    "program": 81,
    "track": "Lead Synth",
    "center": 76,
    "range": [
     69,
     84
    ],
    "velocity": 82,
    "gain": 0.75,
    "pan": 0.05,
    "reverb": 0.26,
    "delay": 0.22,
    "delay_beats": 0.75,
    "gate": 0.9,
    "rhythms": {
     "A": [
      [
       [
        0,
        0.75
       ],
       [
        0.75,
        0.25
       ],
       [
        1.0,
        1.0
       ],
       [
        2.0,
        1.5
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.75
       ],
       [
        8.75,
        0.25
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        1.5
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        1.0
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0,
        1.5
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        2.0
       ],
       [
        8.0,
        1.0
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.0
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        9.0,
        1.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.0
       ],
       [
        14.5,
        1.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "synth_chords",
    "program": 90,
    "track": "Synth Chords",
    "velocity": 66,
    "accent": 6,
    "gate": 0.95,
    "voicing": [
     50,
     67
    ],
    "gain": 0.46,
    "pan": -0.15,
    "reverb": 0.24,
    "delay": 0.0,
    "lowpass": 4500,
    "patterns": {
     "intro": [
      [
       0.0,
       3.75
      ]
     ],
     "A": [
      [
       0.0,
       1.75
      ],
      [
       2.0,
       1.75
      ]
     ],
     "B": [
      [
       0.0,
       0.75
      ],
      [
       1.0,
       0.75
      ],
      [
       2.0,
       0.75
      ],
      [
       3.0,
       0.75
      ]
     ],
     "C": [
      [
       0.0,
       3.75
      ]
     ],
     "outro": [
      [
       0.0,
       3.75
      ]
     ]
    }
   },
   "arp": {
    "instrument": "synth_pluck",
    "program": 82,
    "track": "Synth Arp",
    "velocity": 62,
    "accent": 8,
    "gate": 0.8,
    "octave_shift": 12,
    "gain": 0.5,
    "pan": -0.25,
    "reverb": 0.28,
    "delay": 0.28,
    "delay_beats": 0.75,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     },
     "A": {
      "step": 0.5,
      "shape": [
       0,
       1,
       2,
       3,
       2,
       1,
       2,
       null
      ]
     },
     "B": {
      "step": 0.25,
      "shape": [
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       1,
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       1,
       2,
       3,
       2,
       1,
       2,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Synth Pad",
    "velocity": 64,
    "gain": 0.2,
    "pan": 0.0,
    "reverb": 0.4,
    "delay": 0.0,
    "lowpass": 3800,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_synth",
    "program": 39,
    "track": "Synth Bass",
    "velocity": 100,
    "accent": 6,
    "gate": 0.9,
    "gain": 1.05,
    "pan": 0.0,
    "reverb": 0.02,
    "delay": 0.0,
    "lowpass": 1600,
    "patterns": {
     "intro": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.5,
       0.5,
       "root"
      ],
      [
       1.0,
       0.5,
       "octave"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "root"
      ],
      [
       2.5,
       0.5,
       "root"
      ],
      [
       3.0,
       0.5,
       "octave"
      ],
      [
       3.5,
       0.5,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.5,
       0.5,
       "root"
      ],
      [
       1.0,
       0.5,
       "octave"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "root"
      ],
      [
       2.5,
       0.5,
       "octave"
      ],
      [
       3.0,
       0.5,
       "root"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "B": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.5,
       0.5,
       "octave"
      ],
      [
       1.0,
       0.5,
       "root"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "octave"
      ],
      [
       2.5,
       0.5,
       "root"
      ],
      [
       3.0,
       0.5,
       "octave"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "C": [
      [
       0.0,
       1.75,
       "root"
      ],
      [
       2.0,
       1.0,
       "octave"
      ],
      [
       3.0,
       0.5,
       "fifth"
      ],
      [
       3.5,
       0.5,
       "approach"
      ]
     ],
     "outro": [
      [
       0.0,
       0.5,
       "root"
      ],
      [
       0.5,
       0.5,
       "root"
      ],
      [
       1.0,
       0.5,
       "octave"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "root"
      ],
      [
       2.5,
       0.5,
       "octave"
      ],
      [
       3.0,
       0.5,
       "root"
      ],
      [
       3.5,
       0.5,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "synthwave",
    "track": "Drums",
    "gain": 0.5,
    "reverb": 0.14,
    "delay": 0.0,
    "fills": "synthwave",
    "crash": true,
    "velocities": {
     "kick": 110,
     "snare": 98,
     "clap": 70,
     "hat": 68,
     "ohat": 60,
     "ride": 66,
     "crash": 86,
     "tom": 88
    },
    "patterns": {
     "intro": {
      "kick": "X...x...X...x...",
      "hat": "o.o.o.o.o.o.o.o."
     },
     "A": {
      "kick": "X...X...X...X...",
      "snare": "....X.......X...",
      "hat": "X...x...X...x...",
      "ohat": "..x...x...x...x."
     },
     "B": {
      "kick": "X...X...X...X...",
      "snare": "....X.......X...",
      "clap": "....x.......x...",
      "hat": "X.x.x.x.X.x.x.x.",
      "ohat": "..x...x...x...x."
     },
     "C": {
      "kick": "X.......X.......",
      "snare": "........X.......",
      "hat": "x.x.x.x.x.x.x.x."
     },
     "outro": {
      "kick": "X...x...X...x...",
      "snare": "....X.......X...",
      "hat": "x.o.x.o.x.o.x.o."
     }
    }
   },
   "mix": {
    "master_lowpass": 15000,
    "master_highpass": 30,
    "reverb_seconds": 2.2,
    "reverb_damp": 6500,
    "tail_seconds": 2.6,
    "fade_in": 0.8,
    "fade_out": 3.2,
    "vinyl": 0.0,
    "target_peak_db": -1.0
   }
  },
  "acoustic": {
   "title": "어쿠스틱 (acoustic)",
   "summary": "아침 햇살, 가벼운 기타 스트럼과 부드러운 피아노. 산책용.",
   "default_key": "G",
   "default_bpm": 96,
   "swing": 0.05,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "I",
     "V",
     "vi",
     "IV"
    ],
    "A": [
     "I",
     "V",
     "vi",
     "IV"
    ],
    "B": [
     "vi",
     "IV",
     "I",
     "V"
    ],
    "C": [
     "IV",
     "I",
     "V",
     "vi"
    ],
    "outro": [
     "IV",
     "I",
     "V",
     "I"
    ]
   },
   "alt_progressions": {
    "A": [
     "I",
     "IV",
     "vi",
     "V"
    ],
    "B": [
     "IV",
     "I",
     "V",
     "vi"
    ],
    "C": [
     "vi",
     "IV",
     "V",
     "I"
    ]
   },
   "melody": {
    "instrument": "lead_piano",
    "program": 0,
    "track": "Piano Lead",
    "center": 75,
    "range": [
     69,
     84
    ],
    "velocity": 68,
    "gain": 0.75,
    "pan": 0.12,
    "reverb": 0.34,
    "delay": 0.12,
    "delay_beats": 1.0,
    "gate": 0.95,
    "rhythms": {
     "A": [
      [
       [
        0,
        1.0
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.5
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.5
       ],
       [
        8.0,
        1.0
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0.5,
        1.0
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.5
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        1.0
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        2.0
       ],
       [
        9.0,
        1.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.0
       ],
       [
        14.5,
        1.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "guitar_pluck",
    "program": 25,
    "track": "Acoustic Guitar",
    "strum": 0.035,
    "alternate_strum": true,
    "accent_per_beat": 6,
    "velocity": 68,
    "accent": 8,
    "gate": 0.9,
    "voicing": [
     50,
     67
    ],
    "gain": 0.42,
    "pan": -0.14,
    "reverb": 0.24,
    "delay": 0.0,
    "lowpass": 5500,
    "patterns": {
     "intro": [
      [
       0.0,
       0.5
      ],
      [
       1.0,
       0.5
      ],
      [
       1.5,
       0.5
      ],
      [
       2.5,
       0.5
      ],
      [
       3.0,
       0.5
      ]
     ],
     "A": [
      [
       0.0,
       0.45
      ],
      [
       0.5,
       0.45
      ],
      [
       1.0,
       0.45
      ],
      [
       1.5,
       0.45
      ],
      [
       2.0,
       0.45
      ],
      [
       2.5,
       0.45
      ],
      [
       3.0,
       0.45
      ],
      [
       3.5,
       0.45
      ]
     ],
     "B": [
      [
       0.0,
       0.45
      ],
      [
       0.5,
       0.45
      ],
      [
       1.0,
       0.45
      ],
      [
       1.5,
       0.45
      ],
      [
       2.0,
       0.45
      ],
      [
       2.5,
       0.45
      ],
      [
       3.0,
       0.45
      ],
      [
       3.5,
       0.45
      ]
     ],
     "C": [
      [
       0.0,
       0.9
      ],
      [
       1.0,
       0.45
      ],
      [
       2.0,
       0.9
      ],
      [
       3.0,
       0.45
      ]
     ],
     "outro": [
      [
       0.0,
       0.9
      ],
      [
       2.0,
       0.9
      ],
      [
       3.0,
       0.45
      ]
     ]
    }
   },
   "arp": {
    "instrument": "pluck_soft",
    "program": 11,
    "track": "Bells Arp",
    "velocity": 52,
    "accent": 6,
    "gate": 0.85,
    "octave_shift": 12,
    "gain": 0.3,
    "pan": 0.28,
    "reverb": 0.42,
    "delay": 0.25,
    "delay_beats": 0.75,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     },
     "B": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       2,
       null,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       2,
       3,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 52,
    "gain": 0.16,
    "pan": 0.0,
    "reverb": 0.4,
    "delay": 0.0,
    "lowpass": 2600,
    "sections": [
     "intro",
     "A",
     "B",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_round",
    "program": 32,
    "track": "Bass",
    "velocity": 92,
    "accent": 6,
    "gate": 0.93,
    "gain": 0.56,
    "pan": 0.0,
    "reverb": 0.04,
    "delay": 0.0,
    "lowpass": 1100,
    "patterns": {
     "intro": [
      [
       0.0,
       3.5,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       1.5,
       0.75,
       "root"
      ],
      [
       2.5,
       1.0,
       "fifth"
      ],
      [
       3.5,
       0.5,
       "root"
      ]
     ],
     "B": [
      [
       0.0,
       1.5,
       "root"
      ],
      [
       1.5,
       0.5,
       "root"
      ],
      [
       2.0,
       0.5,
       "octave"
      ],
      [
       2.5,
       0.75,
       "fifth"
      ],
      [
       3.25,
       0.75,
       "root"
      ]
     ],
     "C": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "fifth"
      ]
     ],
     "outro": [
      [
       0.0,
       2.0,
       "root"
      ],
      [
       2.0,
       2.0,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "acoustic",
    "track": "Drums",
    "gain": 0.52,
    "reverb": 0.16,
    "delay": 0.0,
    "fills": "lofi",
    "crash": false,
    "velocities": {
     "kick": 98,
     "snare": 84,
     "rim": 66,
     "shaker": 56,
     "hat": 60,
     "ohat": 50,
     "tom": 82
    },
    "patterns": {
     "intro": {
      "kick": "x...............",
      "shaker": "o.o.o.o.o.o.o.o."
     },
     "A": {
      "kick": "X.....x...x.....",
      "snare": "....X.......X...",
      "shaker": "X.o.x.o.X.o.x.o."
     },
     "B": {
      "kick": "X.....x.x.x.....",
      "snare": "....X.......X...",
      "shaker": "X.o.x.o.X.o.x.o.",
      "ohat": "..............o."
     },
     "C": {
      "kick": "X.......x.......",
      "rim": "........X.......",
      "shaker": "o.o.o.o.o.o.o.o."
     },
     "outro": {
      "kick": "X.......x.......",
      "rim": "....o.......o...",
      "shaker": "o.o.o.o.o.o.o.o."
     }
    }
   },
   "mix": {
    "master_lowpass": 14000,
    "master_highpass": 30,
    "reverb_seconds": 2.2,
    "reverb_damp": 6000,
    "tail_seconds": 2.8,
    "fade_in": 1.0,
    "fade_out": 3.0,
    "vinyl": 0.0,
    "target_peak_db": -1.0
   }
  },
  "edm": {
   "title": "EDM (edm)",
   "summary": "128 BPM 4온더플로어. 단단한 킥과 서브 베이스, 넓은 슈퍼소우 코드, 드롭과 빌드업.",
   "default_key": "Am",
   "default_bpm": 128,
   "swing": 0.0,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "i",
     "VI",
     "III",
     "VII"
    ],
    "A": [
     "i",
     "VI",
     "III",
     "VII",
     "i",
     "VI",
     "VII",
     "VII"
    ],
    "B": [
     "VI",
     "VII",
     "i",
     "i",
     "VI",
     "VII",
     "III",
     "VII"
    ],
    "C": [
     "iv",
     "VI",
     "III",
     "VII"
    ],
    "outro": [
     "i",
     "VI",
     "III",
     "i"
    ]
   },
   "alt_progressions": {
    "A": [
     "i",
     "III",
     "VI",
     "VII",
     "i",
     "III",
     "VII",
     "VII"
    ],
    "B": [
     "i",
     "VII",
     "VI",
     "VII",
     "i",
     "VII",
     "VI",
     "VII"
    ],
    "C": [
     "VI",
     "iv",
     "VII",
     "i"
    ]
   },
   "melody": {
    "instrument": "edm_lead",
    "program": 81,
    "track": "EDM Lead",
    "center": 77,
    "range": [
     69,
     84
    ],
    "velocity": 94,
    "gain": 0.74,
    "pan": 0.0,
    "reverb": 0.18,
    "delay": 0.2,
    "delay_beats": 0.75,
    "gate": 0.86,
    "rhythms": {
     "A": [
      [
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.5
       ],
       [
        6.5,
        0.5
       ],
       [
        7.0,
        1.0
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        1.0
       ],
       [
        10.0,
        0.5
       ],
       [
        10.5,
        0.5
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ],
      [
       [
        0.0,
        1.0
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.5
       ],
       [
        3.5,
        0.5
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        0.5
       ],
       [
        6.5,
        1.5
       ],
       [
        8.0,
        1.0
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.5
       ],
       [
        14.0,
        1.0
       ],
       [
        15.0,
        1.0
       ]
      ]
     ],
     "B": [
      [
       [
        0.0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        0.5
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        1.0
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        0.5
       ],
       [
        4.5,
        0.5
       ],
       [
        5.0,
        1.0
       ],
       [
        6.0,
        0.5
       ],
       [
        6.5,
        0.5
       ],
       [
        7.0,
        1.0
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.5
       ],
       [
        11.5,
        0.5
       ],
       [
        12.0,
        1.0
       ],
       [
        13.0,
        0.5
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "C": [
      [
       [
        0.0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        4.0,
        3.0
       ],
       [
        7.5,
        0.5
       ],
       [
        8.0,
        1.5
       ],
       [
        10.0,
        2.0
       ],
       [
        12.0,
        3.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "supersaw",
    "program": 90,
    "track": "Supersaw Chords",
    "velocity": 78,
    "accent": 10,
    "gate": 0.75,
    "voicing": [
     50,
     67
    ],
    "gain": 0.72,
    "pan": -0.05,
    "reverb": 0.14,
    "delay": 0.0,
    "lowpass": 9000,
    "patterns": {
     "intro": [
      [
       0.0,
       0.5
      ]
     ],
     "A": [
      [
       0.5,
       0.3
      ],
      [
       1.5,
       0.3
      ],
      [
       2.5,
       0.3
      ],
      [
       3.5,
       0.3
      ]
     ],
     "B": [
      [
       0.0,
       0.22
      ],
      [
       0.5,
       0.22
      ],
      [
       1.0,
       0.22
      ],
      [
       1.5,
       0.22
      ],
      [
       2.0,
       0.22
      ],
      [
       2.5,
       0.22
      ],
      [
       3.0,
       0.22
      ],
      [
       3.5,
       0.22
      ]
     ],
     "C": [
      [
       0.0,
       3.2
      ]
     ],
     "outro": [
      [
       0.0,
       1.5
      ],
      [
       2.0,
       1.5
      ]
     ]
    }
   },
   "arp": {
    "instrument": "synth_pluck",
    "program": 82,
    "track": "Synth Arp",
    "velocity": 58,
    "accent": 10,
    "gate": 0.7,
    "octave_shift": 12,
    "gain": 0.53,
    "pan": -0.3,
    "reverb": 0.2,
    "delay": 0.24,
    "delay_beats": 0.5,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     },
     "A": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       null,
       1,
       null,
       3,
       null
      ]
     },
     "B": {
      "step": 0.25,
      "shape": [
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       1,
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Pad",
    "velocity": 50,
    "gain": 0.3,
    "pan": 0.0,
    "reverb": 0.38,
    "delay": 0.0,
    "lowpass": 3200,
    "sections": [
     "intro",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_synth",
    "program": 39,
    "track": "Sub Bass",
    "velocity": 106,
    "accent": 4,
    "gate": 0.86,
    "gain": 0.85,
    "pan": 0.0,
    "reverb": 0.0,
    "delay": 0.0,
    "lowpass": 1200,
    "patterns": {
     "intro": [
      [
       0.0,
       0.95,
       "root"
      ],
      [
       1.0,
       0.95,
       "root"
      ],
      [
       2.0,
       0.95,
       "root"
      ],
      [
       3.0,
       0.95,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       0.95,
       "root"
      ],
      [
       0.5,
       0.2,
       "octave"
      ],
      [
       1.0,
       0.95,
       "root"
      ],
      [
       1.5,
       0.2,
       "octave"
      ],
      [
       2.0,
       0.95,
       "root"
      ],
      [
       2.5,
       0.2,
       "fifth"
      ],
      [
       3.0,
       0.95,
       "root"
      ],
      [
       3.5,
       0.2,
       "octave"
      ]
     ],
     "B": [
      [
       0.0,
       0.95,
       "root"
      ],
      [
       0.5,
       0.2,
       "octave"
      ],
      [
       1.0,
       0.95,
       "root"
      ],
      [
       1.5,
       0.2,
       "fifth"
      ],
      [
       2.0,
       0.95,
       "root"
      ],
      [
       2.5,
       0.2,
       "octave"
      ],
      [
       3.0,
       0.95,
       "root"
      ],
      [
       3.5,
       0.2,
       "approach"
      ]
     ],
     "C": [
      [
       0.0,
       1.9,
       "root"
      ],
      [
       2.0,
       1.9,
       "root"
      ]
     ],
     "outro": [
      [
       0.0,
       0.95,
       "root"
      ],
      [
       1.0,
       0.95,
       "root"
      ],
      [
       2.0,
       0.95,
       "root"
      ],
      [
       3.0,
       0.95,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "edm",
    "track": "Drums",
    "gain": 0.38,
    "reverb": 0.06,
    "delay": 0.0,
    "fills": "edm",
    "crash": true,
    "velocities": {
     "kick": 112,
     "snare": 86,
     "clap": 100,
     "hat": 58,
     "ohat": 54,
     "ride": 60,
     "crash": 86,
     "tom": 88
    },
    "patterns": {
     "intro": {
      "kick": "X...X...X...X...",
      "hat": "..x...x...x...x."
     },
     "A": {
      "kick": "X...X...X...X...",
      "clap": "....X.......X...",
      "snare": "....o.......o...",
      "hat": ".x.x.x.x.x.x.x.x",
      "ohat": "..x...x...x...x."
     },
     "B": {
      "kick": "X...X...X...X...",
      "clap": "....X.......X...",
      "snare": "....o.......o...",
      "hat": "xx.xxx.xxx.xxx.x",
      "ohat": "..x...x...x...x."
     },
     "C": {
      "kick": "X.......X.......",
      "clap": "....X.......X...",
      "ohat": "..x...x...x...x."
     },
     "outro": {
      "kick": "X...X...X...X...",
      "hat": "..x...x...x...x.",
      "clap": "....o.......o..."
     }
    }
   },
   "mix": {
    "master_lowpass": 16500,
    "master_highpass": 28,
    "reverb_seconds": 1.4,
    "reverb_damp": 7000,
    "tail_seconds": 1.8,
    "fade_in": 0.4,
    "fade_out": 3.2,
    "vinyl": 0.0,
    "air_db": 2.0,
    "air_fc": 2800.0,
    "target_peak_db": -1.0
   }
  },
  "phonk": {
   "title": "폰크 (phonk)",
   "summary": "140 BPM 어둡고 무거운 폰크. 808 베이스, 둔탁한 킥, 카우벨 훅.",
   "default_key": "Cm",
   "default_bpm": 140,
   "swing": 0.0,
   "parts": [
    "melody",
    "chords",
    "arp",
    "pad",
    "bass",
    "drums"
   ],
   "progressions": {
    "intro": [
     "i",
     "VI"
    ],
    "A": [
     "i",
     "VI",
     "VII",
     "i"
    ],
    "B": [
     "i",
     "VI",
     "iv",
     "VII"
    ],
    "C": [
     "iv",
     "VII",
     "i",
     "i"
    ],
    "outro": [
     "i",
     "VI",
     "i",
     "i"
    ]
   },
   "alt_progressions": {
    "A": [
     "i",
     "VII",
     "VI",
     "i"
    ],
    "B": [
     "i",
     "iv",
     "VI",
     "VII"
    ],
    "C": [
     "VI",
     "VII",
     "i",
     "i"
    ]
   },
   "melody": {
    "instrument": "phonk_bell",
    "program": 14,
    "track": "Dark Bell Lead",
    "center": 76,
    "range": [
     69,
     84
    ],
    "velocity": 88,
    "gain": 0.62,
    "pan": 0.1,
    "reverb": 0.22,
    "delay": 0.14,
    "delay_beats": 0.5,
    "gate": 0.9,
    "rhythms": {
     "A": [
      [
       [
        0.0,
        1.0
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        2.0
       ],
       [
        4.0,
        1.5
       ],
       [
        6.0,
        1.0
       ],
       [
        7.0,
        1.0
       ],
       [
        8.5,
        1.0
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.5
       ],
       [
        12.0,
        2.0
       ],
       [
        14.5,
        0.5
       ],
       [
        15.0,
        1.0
       ]
      ],
      [
       [
        0.0,
        0.75
       ],
       [
        0.75,
        0.75
       ],
       [
        1.5,
        0.5
       ],
       [
        2.0,
        2.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.5
       ],
       [
        8.0,
        1.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        1.0
       ],
       [
        13.5,
        0.5
       ],
       [
        14.0,
        2.0
       ]
      ]
     ],
     "B": [
      [
       [
        0.0,
        0.5
       ],
       [
        0.5,
        0.5
       ],
       [
        1.0,
        1.0
       ],
       [
        2.0,
        0.5
       ],
       [
        2.5,
        0.5
       ],
       [
        3.0,
        1.0
       ],
       [
        4.0,
        1.0
       ],
       [
        5.0,
        0.5
       ],
       [
        5.5,
        0.5
       ],
       [
        6.0,
        1.5
       ],
       [
        7.5,
        0.5
       ],
       [
        8.0,
        0.5
       ],
       [
        8.5,
        0.5
       ],
       [
        9.0,
        0.5
       ],
       [
        9.5,
        0.5
       ],
       [
        10.0,
        1.0
       ],
       [
        11.0,
        1.0
       ],
       [
        12.0,
        2.0
       ],
       [
        14.5,
        0.5
       ],
       [
        15.0,
        1.0
       ]
      ]
     ],
     "C": [
      [
       [
        0.0,
        2.0
       ],
       [
        2.5,
        1.5
       ],
       [
        4.0,
        3.0
       ],
       [
        7.5,
        0.5
       ],
       [
        8.0,
        1.5
       ],
       [
        10.0,
        2.0
       ],
       [
        12.0,
        3.5
       ]
      ]
     ]
    }
   },
   "chords": {
    "instrument": "synth_chords",
    "program": 90,
    "track": "Synth Stabs",
    "velocity": 70,
    "accent": 8,
    "gate": 0.5,
    "voicing": [
     50,
     67
    ],
    "gain": 0.49,
    "pan": 0.18,
    "reverb": 0.18,
    "delay": 0.0,
    "lowpass": 4200,
    "patterns": {
     "intro": [
      [
       0.0,
       0.6
      ]
     ],
     "A": [
      [
       0.0,
       0.35
      ],
      [
       1.5,
       0.25
      ],
      [
       2.5,
       0.35
      ]
     ],
     "B": [
      [
       0.0,
       0.25
      ],
      [
       0.75,
       0.25
      ],
      [
       1.5,
       0.25
      ],
      [
       2.5,
       0.25
      ],
      [
       3.25,
       0.25
      ]
     ],
     "C": [
      [
       0.0,
       3.5
      ]
     ],
     "outro": [
      [
       0.0,
       2.0
      ]
     ]
    }
   },
   "arp": {
    "instrument": "synth_pluck",
    "program": 82,
    "track": "Bell Arp",
    "velocity": 52,
    "accent": 8,
    "gate": 0.7,
    "octave_shift": 12,
    "gain": 0.45,
    "pan": -0.28,
    "reverb": 0.26,
    "delay": 0.18,
    "delay_beats": 0.5,
    "sections": {
     "intro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       null,
       1,
       null,
       3,
       null
      ]
     },
     "B": {
      "step": 0.25,
      "shape": [
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       1,
       0,
       1,
       2,
       3,
       4,
       3,
       2,
       null
      ]
     },
     "C": {
      "step": 0.5,
      "shape": [
       0,
       null,
       2,
       1,
       null,
       3,
       2,
       null
      ]
     },
     "outro": {
      "step": 0.5,
      "shape": [
       0,
       null,
       1,
       null,
       2,
       null,
       3,
       null
      ]
     }
    }
   },
   "pad": {
    "instrument": "pad_warm",
    "program": 89,
    "track": "Dark Pad",
    "velocity": 46,
    "gain": 0.36,
    "pan": 0.0,
    "reverb": 0.34,
    "delay": 0.0,
    "lowpass": 2200,
    "sections": [
     "intro",
     "C",
     "outro"
    ]
   },
   "bass": {
    "instrument": "bass_808",
    "program": 38,
    "track": "808 Bass",
    "velocity": 104,
    "accent": 4,
    "gate": 0.98,
    "gain": 0.55,
    "pan": 0.0,
    "reverb": 0.0,
    "delay": 0.0,
    "lowpass": 900,
    "patterns": {
     "intro": [
      [
       0.0,
       1.9,
       "root"
      ],
      [
       2.0,
       1.9,
       "root"
      ]
     ],
     "A": [
      [
       0.0,
       1.9,
       "root"
      ],
      [
       2.0,
       0.45,
       "root"
      ],
      [
       2.75,
       1.2,
       "fifth"
      ]
     ],
     "B": [
      [
       0.0,
       1.9,
       "root"
      ],
      [
       2.0,
       0.45,
       "root"
      ],
      [
       2.75,
       0.65,
       "fifth"
      ],
      [
       3.5,
       0.45,
       "octave"
      ]
     ],
     "C": [
      [
       0.0,
       3.8,
       "root"
      ]
     ],
     "outro": [
      [
       0.0,
       1.9,
       "root"
      ],
      [
       2.0,
       1.9,
       "root"
      ]
     ]
    }
   },
   "drums": {
    "kit": "phonk",
    "track": "Drums",
    "gain": 0.42,
    "reverb": 0.08,
    "delay": 0.0,
    "fills": "phonk",
    "crash": true,
    "velocities": {
     "kick": 116,
     "snare": 96,
     "clap": 92,
     "cowbell": 82,
     "hat": 44,
     "ohat": 40,
     "crash": 82,
     "tom": 84,
     "ride": 56
    },
    "patterns": {
     "intro": {
      "kick": "X.......X.......",
      "cowbell": "x.......x......."
     },
     "A": {
      "kick": "X.......X..x....",
      "snare": "....X.......X...",
      "clap": "....x.......x...",
      "cowbell": "......x...x...x.",
      "hat": ".x.x.x.x.x.x.x.x"
     },
     "B": {
      "kick": "X.......X..x..x.",
      "snare": "....X.......X...",
      "clap": "....x.......x...",
      "cowbell": "......x...x...x.",
      "hat": ".x.x.x.x.x.x.x.x",
      "ohat": "..........o....."
     },
     "C": {
      "kick": "X...............",
      "cowbell": "x...x...x...x..."
     },
     "outro": {
      "kick": "X.......X.......",
      "snare": "....x.......x...",
      "cowbell": "x.......x......."
     }
    }
   },
   "mix": {
    "master_lowpass": 15000,
    "master_highpass": 30,
    "reverb_seconds": 1.8,
    "reverb_damp": 6000,
    "tail_seconds": 2.0,
    "fade_in": 0.6,
    "fade_out": 3.0,
    "vinyl": 0.0,
    "target_peak_db": -1.0
   }
  }
 },
 "genreAliases": {
  "lofi": [
   [
    "로파이",
    100
   ],
   [
    "로우파이",
    95
   ],
   [
    "로파이힙합",
    95
   ],
   [
    "로피",
    80
   ],
   [
    "노파이",
    85
   ],
   [
    "로파",
    60
   ],
   [
    "로퍄이",
    80
   ],
   [
    "로파이무드",
    80
   ],
   [
    "lofi",
    100
   ],
   [
    "lo-fi",
    100
   ],
   [
    "lo fi",
    100
   ],
   [
    "lowfi",
    90
   ],
   [
    "low-fi",
    90
   ],
   [
    "low fi",
    90
   ],
   [
    "lofihiphop",
    90
   ],
   [
    "lo-fi hip hop",
    90
   ],
   [
    "chillhop",
    80
   ],
   [
    "lofi beats",
    90
   ],
   [
    "로파이비트",
    85
   ],
   [
    "힙합",
    70
   ],
   [
    "hip hop",
    70
   ],
   [
    "hiphop",
    70
   ],
   [
    "붐뱁",
    70
   ],
   [
    "boom bap",
    70
   ],
   [
    "boombap",
    70
   ]
  ],
  "ambient": [
   [
    "앰비언트",
    100
   ],
   [
    "엠비언트",
    95
   ],
   [
    "암비언트",
    85
   ],
   [
    "앤비언트",
    85
   ],
   [
    "앰비언",
    85
   ],
   [
    "엠비언",
    85
   ],
   [
    "앰비",
    60
   ],
   [
    "엠비",
    60
   ],
   [
    "엠비언스",
    80
   ],
   [
    "ambient",
    100
   ],
   [
    "ambience",
    95
   ],
   [
    "ambient music",
    95
   ],
   [
    "앰비언트음악",
    95
   ],
   [
    "뉴에이지",
    65
   ],
   [
    "new age",
    65
   ]
  ],
  "citypop": [
   [
    "시티팝",
    100
   ],
   [
    "씨티팝",
    95
   ],
   [
    "싯티팝",
    85
   ],
   [
    "시티펍",
    80
   ],
   [
    "시티 팝",
    100
   ],
   [
    "시티팦",
    80
   ],
   [
    "citypop",
    100
   ],
   [
    "city-pop",
    100
   ],
   [
    "city pop",
    100
   ],
   [
    "citypops",
    90
   ]
  ],
  "jazz": [
   [
    "재즈",
    100
   ],
   [
    "제즈",
    95
   ],
   [
    "쟈즈",
    90
   ],
   [
    "재쯔",
    80
   ],
   [
    "제쯔",
    80
   ],
   [
    "jazz",
    100
   ],
   [
    "jaz",
    85
   ],
   [
    "jass",
    80
   ],
   [
    "jazz piano",
    90
   ],
   [
    "재즈피아노",
    90
   ],
   [
    "비밥",
    80
   ],
   [
    "bebop",
    80
   ],
   [
    "보사노바",
    70
   ],
   [
    "bossa",
    70
   ],
   [
    "bossa nova",
    70
   ],
   [
    "스무스재즈",
    90
   ],
   [
    "smooth jazz",
    90
   ],
   [
    "스윙재즈",
    95
   ],
   [
    "라운지",
    65
   ],
   [
    "lounge",
    65
   ],
   [
    "스탠다드재즈",
    90
   ]
  ],
  "synthwave": [
   [
    "신스웨이브",
    100
   ],
   [
    "씬스웨이브",
    85
   ],
   [
    "신스웨입",
    80
   ],
   [
    "신스 웨이브",
    100
   ],
   [
    "신스",
    60
   ],
   [
    "네온",
    60
   ],
   [
    "네온신스",
    80
   ],
   [
    "레트로웨이브",
    90
   ],
   [
    "synthwave",
    100
   ],
   [
    "synth-wave",
    100
   ],
   [
    "synth wave",
    100
   ],
   [
    "synth",
    60
   ],
   [
    "retrowave",
    90
   ],
   [
    "retro wave",
    90
   ],
   [
    "outrun",
    80
   ],
   [
    "아웃런",
    80
   ]
  ],
  "acoustic": [
   [
    "어쿠스틱",
    100
   ],
   [
    "어커스틱",
    90
   ],
   [
    "아쿠스틱",
    90
   ],
   [
    "어쿠스팁",
    80
   ],
   [
    "어쿠스틱기타",
    95
   ],
   [
    "어쿠스틱 기타",
    95
   ],
   [
    "통기타",
    85
   ],
   [
    "어쿠",
    60
   ],
   [
    "acoustic",
    100
   ],
   [
    "acustic",
    85
   ],
   [
    "akustic",
    85
   ],
   [
    "acoustic guitar",
    95
   ],
   [
    "발라드",
    70
   ],
   [
    "ballad",
    70
   ],
   [
    "포크",
    70
   ],
   [
    "folk",
    70
   ]
  ],
  "edm": [
   [
    "이디엠",
    100
   ],
   [
    "에디엠",
    90
   ],
   [
    "이디엠음악",
    95
   ],
   [
    "edm",
    100
   ],
   [
    "일렉트로닉",
    95
   ],
   [
    "일렉트로",
    90
   ],
   [
    "일렉트로닉스",
    90
   ],
   [
    "electronic",
    95
   ],
   [
    "electronica",
    90
   ],
   [
    "댄스",
    70
   ],
   [
    "dance music",
    80
   ],
   [
    "클럽",
    60
   ],
   [
    "club",
    60
   ],
   [
    "하우스",
    65
   ],
   [
    "house music",
    70
   ],
   [
    "테크노",
    80
   ],
   [
    "techno",
    80
   ],
   [
    "트랜스",
    75
   ],
   [
    "trance",
    75
   ],
   [
    "빅룸",
    80
   ],
   [
    "bigroom",
    80
   ],
   [
    "big room",
    80
   ]
  ],
  "phonk": [
   [
    "폰크",
    100
   ],
   [
    "퐁크",
    90
   ],
   [
    "폰ㅋ",
    80
   ],
   [
    "폰크음악",
    95
   ],
   [
    "phonk",
    100
   ],
   [
    "phunk",
    85
   ],
   [
    "phonk music",
    95
   ]
  ]
 },
 "genreApproxNote": {
  "보사노바": "보사노바",
  "bossa": "보사노바",
  "bossa nova": "보사노바",
  "하우스": "하우스",
  "house music": "하우스",
  "테크노": "테크노",
  "techno": "테크노",
  "트랜스": "트랜스",
  "trance": "트랜스",
  "빅룸": "빅룸",
  "bigroom": "빅룸",
  "big room": "빅룸",
  "클럽": "클럽",
  "club": "클럽",
  "댄스": "댄스",
  "네온": "네온",
  "아웃런": "아웃런",
  "힙합": "힙합",
  "hip hop": "힙합",
  "hiphop": "힙합",
  "붐뱁": "붐뱁",
  "boom bap": "붐뱁",
  "boombap": "붐뱁",
  "발라드": "발라드",
  "ballad": "발라드",
  "포크": "포크",
  "folk": "포크",
  "라운지": "라운지",
  "lounge": "라운지",
  "뉴에이지": "뉴에이지",
  "new age": "뉴에이지"
 },
 "genreFallback": {
  "phonk": "edm",
  "edm": "synthwave",
  "house": "edm"
 },
 "unsupportedGenreHints": [
  [
   "(?<![가-힣])(?:록|락)(?![가-힣])|\\brock\\b|\\bmetal\\b|메탈|펑크록",
   "록·메탈 프리셋은 이 엔진에 없습니다. 가장 가까운 것은 synthwave나 acoustic입니다."
  ],
  [
   "케이팝|k-?pop|아이돌",
   "케이팝 프리셋은 없습니다. 시티팝이나 EDM이 가장 가깝습니다."
  ],
  [
   "클래식|classical|오케스트라|orchestra|소나타",
   "클래식 프리셋은 없습니다. ambient나 acoustic이 가장 가깝습니다."
  ],
  [
   "트로트|trot|리게톤|레게|reggae|라틴|latino",
   "그 장르 프리셋은 없습니다. jazz나 acoustic이 가장 가깝습니다."
  ]
 ],
 "instrumentAliases": {
  "drums": [
   "드럼",
   "드럼스",
   "비트",
   "킥",
   "스네어",
   "스네어드럼",
   "하이햇",
   "타악",
   "리듬",
   "박자",
   "drum",
   "drums",
   "beat",
   "beats",
   "percussion",
   "kick",
   "snare",
   "808"
  ],
  "bass": [
   "베이스",
   "베이스기타",
   "저음",
   "bass",
   "base",
   "sub bass",
   "저역"
  ],
  "guitar": [
   "기타",
   "어쿠스틱기타",
   "일렉기타",
   "통기타",
   "guitar",
   "guitars"
  ],
  "piano": [
   "피아노",
   "건반",
   "일렉피아노",
   "piano",
   "keys",
   "keyboard",
   "epiano"
  ],
  "melody": [
   "멜로디",
   "선율",
   "리드",
   "주선율",
   "melody",
   "lead",
   "leads"
  ],
  "arp": [
   "아르페지오",
   "아르페지",
   "아르페吉오",
   "arp",
   "arpeggio",
   "arpeggios",
   "벨소리"
  ],
  "pad": [
   "패드",
   "pad",
   "pads"
  ],
  "chords": [
   "코드",
   "화음",
   "chords",
   "chord"
  ]
 },
 "keepOnlyParts": {
  "piano": [
   "chords",
   "melody"
  ],
  "drums": [
   "drums",
   "bass"
  ],
  "bass": [
   "bass",
   "drums"
  ],
  "guitar": [
   "arp",
   "chords"
  ],
  "melody": [
   "melody"
  ],
  "pad": [
   "pad",
   "chords"
  ],
  "arp": [
   "arp"
  ],
  "chords": [
   "chords"
  ]
 },
 "moodRules": [
  {
   "id": "calm",
   "label": "잔잔한·조용한",
   "order": 21,
   "re": "잔잔|조용|차분|평온|고요|은은|잔득|calm|chill|mellow|quiet|soft|relax|sooth|gentle|peaceful|smooth|easy listening|잔잔하",
   "effects": {
    "tempo_rel": 0.9,
    "bright": -15,
    "reverb": 1.25,
    "creat": -8
   },
   "hint": null
  },
  {
   "id": "night",
   "label": "밤·새벽",
   "order": 22,
   "re": "새벽|밤|야간|자정|심야|한밤|night|midnight|dawn|late night|2am|3am|evening|midnight",
   "effects": {
    "tempo_rel": 0.94,
    "bright": -12,
    "reverb": 1.3,
    "creat": -4
   },
   "hint": null
  },
  {
   "id": "rain",
   "label": "비·빗소리",
   "order": 23,
   "re": "비\\s*오|비오|빗소리|비\\s*내리|장맛비|rain|rainy|storm|비왔",
   "effects": {
    "tempo_rel": 0.96,
    "bright": -10,
    "reverb": 1.2,
    "creat": -3
   },
   "hint": "lofi"
  },
  {
   "id": "energetic",
   "label": "신나는·에너지",
   "order": 24,
   "re": "신나|신나는|에너지|활기|활발|들뜬|흥겨|흥나|energetic|upbeat|exciting|party|pump|hype|workout|exercise|dancey|댄서블|터프",
   "effects": {
    "tempo_rel": 1.06,
    "bright": 12,
    "creat": 6
   },
   "hint": "edm"
  },
  {
   "id": "dark",
   "label": "어두운·무거운·슬픈",
   "order": 25,
   "re": "어둡|어두운|어두워|어둠|무겁|무거운|슬프|슬픈|슬픔|비장|우울|공허|암울|불안|긴장|쓸쓸|외로|차갑|dark|sad|sadness|heavy|gloomy|moody|somber|melanchol|brooding|tense|lonely|eerie|noir",
   "effects": {
    "tempo_rel": 0.97,
    "bright": -28,
    "reverb": 1.15,
    "creat": 4,
    "key_mode": "minor"
   },
   "hint": null
  },
  {
   "id": "warm",
   "label": "밝은·따뜻한",
   "order": 26,
   "re": "밝게|밝은|밝고|밝아|따뜻|따스|화사|반짝|환하|경쾌|사랑스|포근|미소|bright|warm|sunny|cheerful|happy|cozy|cosy|feel good|uplifting|hopeful|sweet",
   "effects": {
    "bright": 20,
    "key_mode": "major",
    "creat": 3
   },
   "hint": null
  },
  {
   "id": "dreamy",
   "label": "몽환·영화 같은",
   "order": 27,
   "re": "몽환|꿈|환상|신비|우주|공간감|영화|시네마|dreamy|dream|ethereal|spacey|cinematic|atmospheric|하늘|구름",
   "effects": {
    "bright": -5,
    "reverb": 1.5,
    "delay": 1.3,
    "creat": 8
   },
   "hint": null
  },
  {
   "id": "study",
   "label": "공부·집중·카페",
   "order": 28,
   "re": "공부|집중|작업|독서|코딩|카페|study|focus|reading|coding|cafe|work music",
   "effects": {
    "creat": -6
   },
   "hint": "lofi"
  },
  {
   "id": "sleep",
   "label": "잠·수면",
   "order": 29,
   "re": "잠\\s*(?:잘|드는|오는|이\\s*안)|수면|자장|최면|숙면|sleep|lullaby|bedtime",
   "effects": {
    "tempo_rel": 0.88,
    "bright": -12,
    "reverb": 1.3,
    "creat": -6
   },
   "hint": "ambient"
  },
  {
   "id": "drive",
   "label": "드라이브·도시",
   "order": 30,
   "re": "드라이브|야경|도심|도시|drive|night drive|city|퇴근길",
   "effects": {
    "bright": 5
   },
   "hint": "citypop"
  },
  {
   "id": "summer",
   "label": "여름·바다",
   "order": 31,
   "re": "여름|한여름|바다|휴가|해변|summer|beach|vacation|바캉스",
   "effects": {
    "bright": 10
   },
   "hint": "citypop"
  },
  {
   "id": "retro",
   "label": "레트로·80년대",
   "order": 32,
   "re": "레트로|복고|80년대|80s|retro|neon|네온|옛날|old school|oldschool|아웃런|outrun",
   "effects": {
    "creat": 2
   },
   "hint": "synthwave"
  },
  {
   "id": "club",
   "label": "클럽·파티",
   "order": 33,
   "re": "클럽|파티|페스티벌|club|festival|rave|dancefloor|dance floor|댄스\\s*플로어",
   "effects": {
    "tempo_rel": 1.05,
    "bright": 8
   },
   "hint": "edm"
  },
  {
   "id": "epic",
   "label": "웅장한",
   "order": 34,
   "re": "웅장|장엄|대서사|스케일|epic|grand|massive|orchestral|거대",
   "effects": {
    "bright": 8,
    "reverb": 1.4,
    "creat": 10
   },
   "hint": null
  },
  {
   "id": "light",
   "label": "가볍고 산뜻한",
   "order": 35,
   "re": "가볍|가벼운|산뜻|상큼|귀여|발랄|light|breezy|fresh|cute|playful",
   "effects": {
    "bright": 12
   },
   "hint": "acoustic"
  },
  {
   "id": "morning",
   "label": "아침·햇살",
   "order": 36,
   "re": "아침|햇살|출근|모닝|morning|sunrise|아침햇살",
   "effects": {
    "bright": 10
   },
   "hint": "acoustic"
  },
  {
   "id": "healing",
   "label": "힐링·위로",
   "order": 37,
   "re": "힐링|위로|치유|healing|comfort|cozy|포근하",
   "effects": {
    "tempo_rel": 0.95,
    "bright": 5,
    "reverb": 1.2
   },
   "hint": null
  },
  {
   "id": "romantic",
   "label": "로맨틱",
   "order": 38,
   "re": "로맨틱|사랑|설레|romantic|love|date|고백",
   "effects": {
    "bright": 8,
    "reverb": 1.15
   },
   "hint": null
  }
 ],
 "stopwords": [
  "a",
  "an",
  "and",
  "at",
  "be",
  "by",
  "do",
  "feel",
  "for",
  "give",
  "in",
  "is",
  "it",
  "just",
  "kind",
  "length",
  "less",
  "like",
  "long",
  "made",
  "make",
  "me",
  "min",
  "minute",
  "minutes",
  "more",
  "music",
  "my",
  "need",
  "of",
  "on",
  "one",
  "or",
  "please",
  "really",
  "sec",
  "second",
  "seconds",
  "some",
  "something",
  "song",
  "sort",
  "style",
  "that",
  "the",
  "this",
  "to",
  "track",
  "tune",
  "very",
  "want",
  "with",
  "would",
  "같은",
  "같은데",
  "같이",
  "거",
  "것",
  "곡",
  "그거",
  "그건",
  "그냥",
  "그대로",
  "그런",
  "그리고",
  "끝까지",
  "나는",
  "내가",
  "너무",
  "네가",
  "노래",
  "느낌",
  "느낌으로",
  "느낌의",
  "다시",
  "대로",
  "더",
  "되는",
  "로",
  "만들",
  "만들어",
  "만들어줘",
  "매우",
  "버전",
  "분위기",
  "분위기로",
  "분위기의",
  "뽑",
  "뽑아",
  "뽑아줘",
  "뽑자",
  "사운드",
  "살짝",
  "새로",
  "수",
  "스타일",
  "스타일로",
  "아주",
  "약간",
  "약간은",
  "없는",
  "완전",
  "으로",
  "음악",
  "이거",
  "이건",
  "이런",
  "이지만",
  "인데",
  "있게",
  "있는",
  "장르",
  "저거",
  "저건",
  "저런",
  "정도",
  "정도로",
  "정말",
  "조금",
  "좀",
  "좋겠",
  "좋고",
  "좋은",
  "지마",
  "진짜",
  "처럼",
  "처음부터",
  "하게",
  "하나",
  "하나만",
  "한곡",
  "한번",
  "한번더",
  "해서",
  "해줘"
 ]
};
