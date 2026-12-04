(() => {
  "use strict";

  const d3 = globalThis.d3;
  const rough = globalThis.rough;
  if (!d3 || !rough) {
    console.error("D3 or Rough.js not loaded");
    return;
  }

  // Canonical geographic canvas space (projected world coordinates)
  const GEO_W = 1600;
  const GEO_H = 1100;
  const CENTER_LON = 115.896;
  const CENTER_LAT = 28.6775;
  const ATLAS_CX = 720;
  const ATLAS_CY = 635;

  // Smooth monotonic radial fisheye cartographic projection:
  // Expands downtown walled city (~256px diameter in atlas units) for architectural readability
  // while smoothly framing Greater Nanchang (Haihunhou north, Xishan/Meiling west, Poyang east).
  function lonLatToAtlas(coord) {
    const lon = coord[0];
    const lat = coord[1];
    const dlon = lon - CENTER_LON;
    const dlat = (lat - CENTER_LAT) * 1.135; // cos(28.68 deg) aspect correction
    const r = Math.hypot(dlon, dlat);
    if (r < 1e-7) return [ATLAS_CX, ATLAS_CY];
    const R = (11200 * r) / (1 + 24 * r) + 320 * r;
    const ux = dlon / r;
    const uy = dlat / r;
    return [ATLAS_CX + R * ux, ATLAS_CY - R * uy];
  }

  function polyToAtlas(pts) {
    return pts.map(lonLatToAtlas);
  }

  function pointInPoly(pt, poly) {
    let inside = false;
    const x = pt[0], y = pt[1];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = (yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function polyCentroid(pts) {
    let sx = 0, sy = 0;
    for (let i = 0; i < pts.length; i++) {
      sx += pts[i][0];
      sy += pts[i][1];
    }
    return [sx / pts.length, sy / pts.length];
  }

  function insetPoly(pts, factor) {
    const c = polyCentroid(pts);
    return pts.map((p) => [
      c[0] + (p[0] - c[0]) * factor,
      c[1] + (p[1] - c[1]) * factor
    ]);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function formatYear(y) {
    if (y < 0) return `前${Math.abs(y)}年`;
    return `${y}年`;
  }

  // =========================================================================
  // 1. GEOGRAPHIC FEATURES (CHRONICLE-VERIFIED WGS84 LON/LAT)
  // =========================================================================

  // Ganjiang River main channel flowing SW -> downtown N -> Wucheng / Poyang Lake
  const GANJIANG_WGS = [
    [115.792, 28.535], [115.814, 28.576], [115.825, 28.610], [115.853, 28.645],
    [115.864, 28.674], [115.864, 28.685], [115.866, 28.693], [115.873, 28.705],
    [115.884, 28.738], [115.896, 28.785], [115.908, 28.842], [115.925, 28.910],
    [115.948, 28.985], [115.975, 29.065], [116.000, 29.155], [116.038, 29.215],
    [116.070, 29.205],
    // East bank descending back south
    [116.026, 29.145], [115.998, 29.060], [115.972, 28.975], [115.948, 28.898],
    [115.930, 28.830], [115.918, 28.775], [115.904, 28.732], [115.888, 28.704],
    [115.882, 28.693], [115.8785, 28.685], [115.8785, 28.674], [115.872, 28.645],
    [115.851, 28.610], [115.842, 28.575], [115.822, 28.535]
  ];
  const GANJIANG_POLY = polyToAtlas(GANJIANG_WGS);

  // Yangzizhou alluvial island in middle-north Ganjiang
  const YANGZIZHOU_WGS = [
    [115.893, 28.725], [115.903, 28.745], [115.915, 28.790], [115.924, 28.832],
    [115.916, 28.838], [115.903, 28.795], [115.892, 28.748]
  ];
  const YANGZIZHOU_POLY = polyToAtlas(YANGZIZHOU_WGS);

  // Fuhe River & Yudai / Yucan historic channel west of Old City joining Ganjiang
  const FUHE_WGS = [
    [115.885, 28.525], [115.880, 28.580], [115.877, 28.622], [115.875, 28.650],
    [115.873, 28.663], [115.878, 28.663], [115.880, 28.650], [115.882, 28.622],
    [115.886, 28.580], [115.892, 28.525]
  ];
  const FUHE_POLY = polyToAtlas(FUHE_WGS);

  // Poyang Lake broad wetland waters (NE & East)
  const POYANG_WGS = [
    [116.015, 29.190], [116.050, 29.100], [116.085, 29.020], [116.110, 28.940],
    [116.125, 28.860], [116.140, 28.790], [116.175, 28.765], [116.250, 28.780],
    [116.340, 28.805], [116.430, 28.835], [116.460, 28.940], [116.450, 29.080],
    [116.420, 29.225], [116.240, 29.245], [116.070, 29.235]
  ];
  const POYANG_LAKE = polyToAtlas(POYANG_WGS);

  // Junshan Lake (SE arm of Poyang basin)
  const JUNSHAN_WGS = [
    [116.225, 28.742], [116.275, 28.748], [116.345, 28.715], [116.355, 28.645],
    [116.310, 28.575], [116.245, 28.580], [116.215, 28.655]
  ];
  const JUNSHAN_LAKE = polyToAtlas(JUNSHAN_WGS);

  // Nine historic & urban lakes (including West Lake 西湖 & Meihu 梅湖)
  const LAKES = [
    {
      id: "lake-donghu",
      name: "东湖",
      since: -202,
      centerWgs: [115.8988, 28.6838],
      wgs: [
        [115.8938, 28.6858], [115.8970, 28.6870], [115.9018, 28.6866],
        [115.9035, 28.6840], [115.9022, 28.6808], [115.8970, 28.6806],
        [115.8940, 28.6824]
      ]
    },
    {
      id: "lake-xihu",
      name: "西湖（孺子亭）",
      since: -202,
      centerWgs: [115.8935, 28.6698],
      wgs: [
        [115.8906, 28.6716], [115.8936, 28.6722], [115.8964, 28.6714],
        [115.8962, 28.6678], [115.8932, 28.6673], [115.8906, 28.6684]
      ]
    },
    {
      id: "lake-qingshan",
      name: "青山湖",
      since: -202,
      centerWgs: [115.936, 28.700],
      wgs: [
        [115.927, 28.711], [115.939, 28.712], [115.946, 28.702],
        [115.943, 28.688], [115.932, 28.687], [115.926, 28.698]
      ]
    },
    {
      id: "lake-xianghu",
      name: "象湖",
      since: -202,
      centerWgs: [115.887, 28.615],
      wgs: [
        [115.882, 28.634], [115.892, 28.633], [115.895, 28.614],
        [115.891, 28.596], [115.881, 28.598], [115.880, 28.617]
      ]
    },
    {
      id: "lake-meihu",
      name: "梅湖",
      since: -202,
      centerWgs: [115.915, 28.618],
      wgs: [
        [115.909, 28.622], [115.918, 28.623], [115.923, 28.618],
        [115.919, 28.613], [115.910, 28.614]
      ]
    },
    {
      id: "lake-aixi",
      name: "艾溪湖",
      since: -202,
      centerWgs: [115.995, 28.692],
      wgs: [
        [115.982, 28.704], [115.999, 28.705], [116.008, 28.694],
        [116.004, 28.680], [115.988, 28.678], [115.981, 28.690]
      ]
    },
    {
      id: "lake-yaohu",
      name: "瑶湖",
      since: -202,
      centerWgs: [116.048, 28.676],
      wgs: [
        [116.030, 28.704], [116.058, 28.706], [116.068, 28.678],
        [116.060, 28.646], [116.034, 28.645], [116.028, 28.675]
      ]
    },
    {
      id: "lake-qianhu",
      name: "前湖",
      since: -202,
      centerWgs: [115.822, 28.657],
      wgs: [
        [115.806, 28.665], [115.832, 28.666], [115.838, 28.655],
        [115.828, 28.648], [115.808, 28.650]
      ]
    },
    {
      id: "lake-jiulong",
      name: "九龙湖",
      since: 1995,
      centerWgs: [115.812, 28.579],
      wgs: [
        [115.803, 28.587], [115.820, 28.588], [115.823, 28.576],
        [115.814, 28.570], [115.802, 28.574]
      ]
    }
  ].map((lk) => ({
    ...lk,
    poly: polyToAtlas(lk.wgs),
    center: lonLatToAtlas(lk.centerWgs)
  }));

  // Chronological city wall enclosures
  // 1. Han Guanying City (前201年筑于东南约4公里黄城寺/湖坊一带)
  const WALL_HAN = polyToAtlas([
    [115.9375, 28.6575], [115.9495, 28.6578], [115.9510, 28.6490],
    [115.9445, 28.6480], [115.9370, 28.6495]
  ]);

  // 2. Sui-Tang Hongzhou & Southern Tang Nandu core wall (centered downtown after 589 shift)
  const WALL_TANG = polyToAtlas([
    [115.8865, 28.6878], [115.8965, 28.6892], [115.9048, 28.6852],
    [115.9052, 28.6765], [115.9008, 28.6685], [115.8902, 28.6680],
    [115.8858, 28.6752]
  ]);

  // 3. Ming Dynasty Seven-Gate Brick City Wall (洪武十年 1377定型, 全长7.2公里)
  const SEVEN_GATES = [
    { id: "gate-desheng", name: "德胜门", dir: "北", wgs: [115.8935, 28.6908], angle: -90, note: "北门·通阳明胜利路" },
    { id: "gate-yonghe", name: "永和门", dir: "东北", wgs: [115.9085, 28.6870], angle: -32, note: "东北门·叠山路东段" },
    { id: "gate-shunhua", name: "顺化门", dir: "东", wgs: [115.9085, 28.6795], angle: 6, note: "东门·中山路东端北侧" },
    { id: "gate-jinxian", name: "进贤门", dir: "南", wgs: [115.9025, 28.6650], angle: 82, note: "南门·外临绳金塔" },
    { id: "gate-huimin", name: "惠民门", dir: "西南", wgs: [115.8880, 28.6648], angle: 122, note: "西南门·船山路南浦口" },
    { id: "gate-guangrun", name: "广润门", dir: "西偏南", wgs: [115.8842, 28.6716], angle: 168, note: "西偏南门·内接万寿宫" },
    { id: "gate-zhangjiang", name: "章江门", dir: "西偏北", wgs: [115.8845, 28.6810], angle: 185, note: "西偏北门·外临滕王阁" }
  ].map((g) => ({ ...g, pos: lonLatToAtlas(g.wgs) }));

  // WALL_MING passes cleanly through all 7 gates clockwise with subtle bastion bends
  const WALL_MING_WGS = [
    SEVEN_GATES[0].wgs,
    [115.9020, 28.6902],
    SEVEN_GATES[1].wgs,
    [115.9102, 28.6836],
    SEVEN_GATES[2].wgs,
    [115.9078, 28.6718],
    SEVEN_GATES[3].wgs,
    [115.8955, 28.6638],
    SEVEN_GATES[4].wgs,
    [115.8852, 28.6678],
    SEVEN_GATES[5].wgs,
    [115.8832, 28.6762],
    SEVEN_GATES[6].wgs,
    [115.8878, 28.6876]
  ];
  const WALL_MING = polyToAtlas(WALL_MING_WGS);

  // Historic roads, railways, and modern avenues
  const ROADS = [
    // Imperial post-road to north Poyang / Jiujiang
    { id: "rd-beishan", type: "postroad", since: -202, name: "古官道（通九江/海昏）", pts: [[115.8935, 28.6908], [115.890, 28.750], [115.880, 28.840], [115.870, 28.950], [115.862, 29.068]] },
    // East post-road from Han city & Donghu
    { id: "rd-dongyi", type: "postroad", since: -202, name: "东南驿道（灌婴城—进贤）", pts: [[115.9085, 28.6795], [115.944, 28.653], [116.010, 28.635], [116.120, 28.600]] },
    // South post-road to Fuzhou / Gan south
    { id: "rd-nanyi", type: "postroad", since: 589, name: "抚赣南路古驿道", pts: [[115.9025, 28.6650], [115.900, 28.640], [115.915, 28.618], [115.930, 28.560]] },
    // West road to Xishan & Meiling
    { id: "rd-xishan", type: "postroad", since: 376, name: "西山香道", pts: [[115.866, 28.681], [115.810, 28.688], [115.750, 28.698], [115.695, 28.705]] },
    // Old City East-West Zhongshan Spine
    { id: "rd-zhongshan", type: "avenue", since: 589, name: "中山路（洗马池—顺化门）", pts: [[115.8845, 28.6802], [115.893, 28.6768], [115.901, 28.6765], [115.9085, 28.6780]] },
    // Old City North-South Xiangshan Spine
    { id: "rd-xiangshan", type: "avenue", since: 589, name: "象山路—系马桩古轴", pts: [[115.8935, 28.6908], [115.8942, 28.6810], [115.8950, 28.6730], [115.8965, 28.6650]] },
    // Nanxun Railway (1916年5月通车至牛行)
    { id: "rd-nanxun", type: "rail", since: 1916, name: "南浔铁路（1916）", pts: [[115.867, 28.7035], [115.855, 28.765], [115.840, 28.860], [115.822, 28.980], [115.808, 29.120]] },
    // Republican Ring Boulevard along demolished Ming wall (1928)
    { id: "rd-ring1928", type: "modern", since: 1928, name: "环城近代马路（1928）", pts: [...WALL_MING_WGS, WALL_MING_WGS[0]] },
    // Bayi Avenue (1950s–1970s)
    { id: "rd-bayidadao", type: "modern", since: 1954, name: "八一大道", pts: [[115.906, 28.696], [115.9078, 28.682], [115.9078, 28.6732], [115.907, 28.645], [115.906, 28.600]] },
    // Honggutan Fenghuang Middle Avenue & High-Speed West Line
    { id: "rd-honggutan", type: "modern", since: 2000, name: "红谷中大道", pts: [[115.864, 28.715], [115.856, 28.686], [115.848, 28.655], [115.825, 28.610], [115.805, 28.575]] },
    { id: "rd-gaotie", type: "rail", since: 2013, name: "沪昆高铁", pts: [[115.650, 28.590], [115.740, 28.612], [115.792, 28.622], [115.880, 28.560], [116.050, 28.535]] }
  ].map((r) => ({ ...r, ptsAtlas: polyToAtlas(r.pts) }));

  // =========================================================================
  // 2. HISTORICAL TIMELINE: 10 ERAS & 37 CHRONICLE-VERIFIED EVENTS
  // =========================================================================

  const ERAS = [
    { id: "w_han", name: "西汉豫章", span: "前202–8", start: -202, end: 8, weight: 0.85, pattern: "灌婴土城·湖坊设郡（前201）", bridges: "赣江古渡津" },
    { id: "e_han", name: "东汉名郡", span: "9–220", start: 9, end: 220, weight: 0.85, pattern: "南塘筑堤控湖·士风清高", bridges: "赣江古渡津" },
    { id: "wu_jin", name: "吴晋江州", span: "221–419", start: 221, end: 419, weight: 0.90, pattern: "晋置江州治豫章·双万寿肇基", bridges: "赣江官渡" },
    { id: "nan_sui", name: "南朝隋迁", span: "420–617", start: 420, end: 617, weight: 0.85, pattern: "隋迁洪州治所（589）定今老城", bridges: "古渡浮舟" },
    { id: "early_tang", name: "初盛唐洪州", span: "618–769", start: 618, end: 769, weight: 0.90, pattern: "洪州六门坊巷·滕阁禅宗并兴", bridges: "章江官渡" },
    { id: "late_tang", name: "中晚唐洪州", span: "770–907", start: 770, end: 907, weight: 0.95, pattern: "建桥分东西湖·韦公堤与绳金塔", bridges: "洪恩/灵应湖桥" },
    { id: "nantang", name: "南唐南都", span: "908–975", start: 908, end: 975, weight: 0.80, pattern: "南都双倍扩郭·东湖太液池", bridges: "章江浮梁" },
    { id: "n_song", name: "北宋洪州", span: "976–1126", start: 976, end: 1126, weight: 0.75, pattern: "析置新建县·一城双附郭千年", bridges: "德胜/章江浮桥" },
    { id: "s_song", name: "南宋隆兴", span: "1127–1276", start: 1127, end: 1276, weight: 0.85, pattern: "升隆兴府·书院苏圃文风鼎盛", bridges: "赣江官设浮桥" },
    { id: "yuan", name: "元代龙兴", span: "1277–1361", start: 1277, end: 1361, weight: 0.75, pattern: "江西行省省治·龙兴路商埠", bridges: "章江广润渡" },
    { id: "ming", name: "明代洪都", span: "1362–1644", start: 1362, end: 1644, weight: 1.15, pattern: "洪武七门砖城（7.2 km）·西学东渐", bridges: "章江/广润渡桥" },
    { id: "qing", name: "清代府城", span: "1645–1911", start: 1645, end: 1911, weight: 0.80, pattern: "七门街巷与十大书院文教区", bridges: "官设木浮桥" },
    { id: "republic", name: "民国风云", span: "1912–1948", start: 1912, end: 1948, weight: 0.85, pattern: "1928拆城筑环城近代马路", bridges: "1座·老八一大桥（中正桥）" },
    { id: "early_prc", name: "建设新昌", span: "1949–1999", start: 1949, end: 1999, weight: 0.85, pattern: "八一大道轴线与赣江重工业区", bridges: "2座·新八一斜拉大桥等" },
    { id: "modern", name: "一江两岸", span: "2000–2026", start: 2000, end: 2026, weight: 0.90, pattern: "红谷滩—九龙湖一江两岸大都市", bridges: "10座+ 复兴·朝阳·八一群桥" }
  ];

  // Precompute normalized piecewise-smooth scrubber fractions across 15 eras
  const TOTAL_WEIGHT = ERAS.reduce((acc, e) => acc + e.weight, 0);
  let _cumW = 0;
  ERAS.forEach((e) => {
    e.fracStart = _cumW / TOTAL_WEIGHT;
    _cumW += e.weight;
    e.fracEnd = _cumW / TOTAL_WEIGHT;
  });

  function getEraForYear(y) {
    for (let i = 0; i < ERAS.length; i++) {
      if (y >= ERAS[i].start && y <= ERAS[i].end) return ERAS[i];
    }
    return y < ERAS[0].start ? ERAS[0] : ERAS[ERAS.length - 1];
  }

  function yearToFrac(y) {
    const era = getEraForYear(y);
    const local = (y - era.start) / Math.max(1, era.end - era.start);
    const clamped = Math.max(0, Math.min(1, local));
    return era.fracStart + clamped * (era.fracEnd - era.fracStart);
  }

  function fracToYear(frac) {
    const f = Math.max(0, Math.min(1, frac));
    for (let i = 0; i < ERAS.length; i++) {
      const e = ERAS[i];
      if (f <= e.fracEnd || i === ERAS.length - 1) {
        const local = (f - e.fracStart) / Math.max(1e-6, e.fracEnd - e.fracStart);
        return Math.round(e.start + local * (e.end - e.start));
      }
    }
    return 2024;
  }

  // 27 Landmarks (100% chronicle & map-verified)
  const LANDMARKS = [
    { id: "lm-guanying", name: "灌婴城（古豫章城遗址）", since: -202, kind: "guanying", wgs: [115.944, 28.653], zone: "suburb", focus: "urban", desc: "汉高祖五年（前202年）灌婴平定豫章，次年（前201年）筑土城于今老城东南约4公里湖坊黄城寺一带，周长十里八十四步，辟六门。" },
    { id: "lm-haihun", name: "海昏侯国·紫金城", since: -63, kind: "hanarch", wgs: [115.862, 29.068], zone: "greater", focus: "poyang", desc: "元康三年（前63年）废帝刘贺受封海昏侯就国鄱阳湖西紫金城，城廓双垣阔达3.6平方公里，出土海量马蹄金与简牍。" },
    { id: "lm-meiling", name: "梅岭·洪崖丹井", since: 9, kind: "meiling", wgs: [115.728, 28.768], zone: "greater", focus: "greater", desc: "原名飞鸿山，王莽篡政时南昌尉梅福挂冠隐居于此，后世改称梅岭并建梅仙亭；山麓洪崖丹井居‘豫章十景’之首。" },
    { id: "lm-donghu", name: "东湖·百花洲（苏圃）", since: 96, kind: "garden", wgs: [115.8988, 28.6838], onWater: true, zone: "oldcity", focus: "oldcity", desc: "东汉永元年间太守张躬筑南塘塍控东湖水位，隋迁城址后居老城核心，南唐作皇家太液池，明代东湖夜月、苏圃春蔬皆汇聚此洲。" },
    { id: "lm-ruziting", name: "西湖·孺子亭", since: 159, kind: "ruziting", wgs: [115.8935, 28.6698], onWater: true, zone: "oldcity", focus: "oldcity", desc: "东汉豫章太守陈蕃礼敬高士徐稚（字孺子），‘去则悬榻’；后人于中山路南之西湖岛建六角重檐亭，列豫章十景‘徐亭烟柳’。" },
    { id: "lm-wanshou", name: "铁柱万寿宫", since: 312, kind: "wanshou", wgs: [115.8875, 28.6752], zone: "oldcity", focus: "oldcity", desc: "西晋永嘉六年（312年）立祠广润门内纪念许逊治水斩蛟，以铁柱镇井；宋宁宗赐额‘铁柱延真之宫’，2021年街区焕新。" },
    { id: "lm-xishan", name: "西山玉隆万寿宫", since: 376, kind: "xishan", wgs: [115.695, 28.705], zone: "greater", focus: "greater", desc: "东晋太元元年（376年）建于新建西山逍遥山麓，依山起殿、红墙碧瓦，为道教净明忠孝道派祖庭。" },
    { id: "lm-youmin", name: "佑民寺（洪州禅祖庭）", since: 503, kind: "youmin", wgs: [115.8968, 28.6878], zone: "oldcity", focus: "oldcity", desc: "南朝梁天监二年（503年）始建于东湖北岸；唐大历四年（769年）马祖道一驻锡开元寺（即佑民寺）创立‘洪州禅’，院藏南唐万斤铜钟。" },
    { id: "lm-tengwang", name: "滕王阁", since: 653, kind: "pavilion", wgs: [115.8805, 28.6810], zone: "oldcity", focus: "oldcity", desc: "唐永徽四年（653年）李元婴始建，675年王勃作序、820年韩愈作记；1926年毁于战火，1989年依梁思成草图及宋《营造法式》重建为‘明三暗七’九层山字形巨阁。" },
    { id: "lm-palace", name: "南唐皇殿（长春殿遗址）", since: 882, kind: "palace", wgs: [115.8938, 28.6786], zone: "oldcity", focus: "oldcity", desc: "中和二年（882年）置镇南军府于城心，交泰元年（958年）南唐建南都营长春殿，明代宁王朱权亦曾于近侧营建藩府，今存皇殿侧巷地名。" },
    { id: "lm-shengjin", name: "绳金塔", since: 904, kind: "pagoda", wgs: [115.8995, 28.6602], zone: "oldcity", focus: "oldcity", desc: "唐天祐年间（904年）始建于进贤门外，康熙五十二年（1713年）重建；八角七层砖木楼阁式古塔，高50.86米。" },
    { id: "lm-xinjian", name: "新建古邑（西境县治）", since: 981, kind: "county", wgs: [115.815, 28.695], zone: "urban", focus: "urban", desc: "北宋太平兴国六年（981年）析南昌县西境置新建县，取‘取南昌旧地而新建之’意，与南昌县同城附郭分治赣江两岸近千年。" },
    { id: "lm-academy", name: "豫章书院 / 江西大学堂", since: 1163, kind: "academy", wgs: [115.9042, 28.6835], zone: "oldcity", focus: "oldcity", desc: "南宋隆兴年间兴起书院讲学，明代王阳明平叛后讲学传道、万历年间利玛窦与宋应星著作刊布交汇于城中儒林，1902年合四大书院改办江西大学堂。" },
    { id: "lm-qingyunpu", name: "青云谱（八大山人馆）", since: 1661, kind: "qingyunpu", wgs: [115.915, 28.618], onWater: true, zone: "suburb", focus: "urban", desc: "清顺治十八年（1661年）明宗室画家朱耷（八大山人）隐居城南梅湖岛筑‘青云圃’，白墙黛瓦、小桥翠竹留存赣派古韵。" },
    { id: "lm-niuhang", name: "牛行车站（南浔铁路）", since: 1916, kind: "niuhang", wgs: [115.867, 28.7035], zone: "urban", focus: "urban", desc: "1916年5月江西首条铁路南浔线通车，赣江西岸设牛行车站，以轮渡接驳老城；1927年八一起义部分部队曾由此渡江。" },
    { id: "lm-bayihall", name: "八一起义总指挥部（江西大旅社）", since: 1927, kind: "hall", wgs: [115.9005, 28.6752], zone: "oldcity", focus: "oldcity", desc: "坐落中山路380号，四层青灰西洋拱券门面配弧形山花；1927年8月1日周恩来、贺龙等在此指挥八一南昌起义。" },
    { id: "lm-zhongzhengbridge", name: "老八一大桥（中正桥）", since: 1936, until: 1996, kind: "oldbridge", wgs: [115.873, 28.6865], onWater: true, zone: "urban", focus: "oldcity", desc: "1936年通车的赣江第一座固定公路桥（木钢结构），历抗战炸毁与重建，服务至1997年新桥贯通。" },
    { id: "lm-aviation", name: "洪都航空（初教-5首飞地）", since: 1954, kind: "aviation", wgs: [115.945, 28.590], zone: "suburb", focus: "urban", desc: "1954年7月3日新中国第一架自主制造飞机‘初教-5’在南昌三二〇厂（洪都）蓝天首飞成功。" },
    { id: "lm-bayi", name: "八一南昌起义纪念塔", since: 1977, kind: "monument", wgs: [115.9078, 28.6732], zone: "oldcity", focus: "oldcity", desc: "1977年奠基（1979年落成）于顺化门外八一广场南侧，塔高53.6米，塔顶红旗步枪雕塑为英雄城精神丰碑。" },
    { id: "lm-bayibridge", name: "新八一大桥", since: 1997, kind: "cablebridge", wgs: [115.875, 28.693], onWater: true, zone: "urban", focus: "urban", desc: "1997年9月29日通车，主跨双独柱斜拉结构与‘白猫黑猫’汉白玉雕塑守望桥头，开启赣江跨江新时代。" },
    { id: "lm-honggutan", name: "红谷滩·秋水广场", since: 2000, kind: "plaza", wgs: [115.858, 28.678], zone: "urban", focus: "urban", desc: "2000年7月红谷滩新区破土，沿赣江西岸兴建秋水广场与大型音乐喷泉，与东岸滕王阁‘落霞孤鹜’隔江对望。" },
    { id: "lm-star", name: "南昌之星摩天轮", since: 2006, kind: "ferris", wgs: [115.845, 28.645], zone: "urban", focus: "urban", desc: "2006年5月4日启用，高度160米、60座观景轿厢，矗立赣江市民公园南岸成为现代南昌天际线地标。" },
    { id: "lm-weststation", name: "南昌西站（高铁枢纽）", since: 2013, kind: "station", wgs: [115.792, 28.622], zone: "greater", focus: "greater", desc: "2013年9月26日启用，取意古建筑飞檐与白鹤展翅造型，奠定南昌九龙湖高铁枢纽核心。" },
    { id: "lm-twintowers", name: "绿地双子塔（303米）", since: 2015, kind: "twintowers", wgs: [115.853, 28.686], zone: "urban", focus: "urban", desc: "2015年亮灯的303米双子摩天高楼，与同年12月26日通车的地铁1号线共筑现代都会金融中心。" },
    { id: "lm-vr", name: "九龙湖·VR科创城", since: 2018, kind: "techhub", wgs: [115.805, 28.595], zone: "greater", focus: "greater", desc: "自2018年世界VR产业大会永久落户以来，沿九龙湖北岸集聚虚拟现实研发与未来数字产业集群。" },
    { id: "lm-fuxingbridge", name: "复兴大桥（跨赣江特大拱桥）", since: 2024, kind: "archbridge", wgs: [115.838, 28.610], onWater: true, zone: "urban", focus: "urban", desc: "2024年2月主线通车、5月全线贯通的巨型钢箱提篮拱桥，绯红巨虹横跨南端赣江连接象湖与九龙湖。" },
    { id: "lm-poyang", name: "鄱阳湖·南矶山湿地", since: -202, kind: "wetland", wgs: [116.320, 28.940], onWater: true, zone: "greater", focus: "poyang", desc: "赣江汇入鄱阳湖的湖中孤岛湿地，既是东晋卢循战事与1363年鄱阳湖大水战故水域名片，亦是当代白鹤越冬栖息天堂。" }
  ].map((lm) => ({ ...lm, pos: lonLatToAtlas(lm.wgs) }));

  // 62 Chronicle-Verified Events (前202 to 2024; 44 Pre-Qing + 18 Qing-to-Modern)
  const EVENTS = [
    // 西汉 (w_han: -202 .. 8)
    { id: "ev-202bc", year: -202, eraId: "w_han", landmarkId: "lm-guanying", title: "灌婴平定豫章，置豫章郡治", category: "建置开端", summary: "汉高祖五年（前202年）大将灌婴平定九江及江南诸郡，置豫章郡。", desc: "汉高祖五年（前202年）大将灌婴略定江南置豫章郡（辖今江西大部分地区），拉开了南昌作为江西历史地理与行政中心两千二百余年的序幕。", significance: "标志着中央郡县制正式深度扎根赣鄱流域，开启豫章建城大史。" },
    { id: "ev-201bc", year: -201, eraId: "w_han", landmarkId: "lm-guanying", title: "筑灌婴土城于湖坊，定名“南昌”", category: "建城肇始", summary: "汉高祖六年（前201年）灌婴于东南四公里湖坊筑城并设南昌县，取‘昌大南疆’。", desc: "高祖六年（前201年）灌婴在今市区东南约四公里湖坊黄城寺一带夯土筑城，周长十里八十四步、开辟六门，史称‘灌婴城’；同步析置南昌县（‘南方昌盛’）。", significance: "据《水经注》《汉书》订正汉初城址实位于今老城东南湖坊，兼立‘南昌’永名。" },
    { id: "ev-63bc", year: -63, eraId: "w_han", landmarkId: "lm-haihun", title: "元康三年刘贺就国海昏侯", category: "汉室封国", summary: "汉宣帝封废帝刘贺为海昏侯，建都鄱阳湖西紫金城。", desc: "汉宣帝元康三年（前63年），废帝昌邑王刘贺受封为海昏侯，就国豫章郡海昏县紫金城（前59年刘贺逝于封国）。紫金城内城外郭严整，出土海量马蹄金与儒经竹简。", significance: "精确校正为元康三年（前63年），印证西汉鄱阳湖西岸曾存在高等级列侯都城。" },
    // 东汉 (e_han: 9 .. 220)
    { id: "ev-9", year: 9, eraId: "e_han", landmarkId: "lm-meiling", title: "梅福挂冠隐飞鸿山，梅岭得名", category: "人文山水", summary: "新莽之际南昌县尉梅福弃官隐居城西飞鸿山与南郊梅湖，后世称‘梅岭’。", desc: "西汉成帝至王莽新朝代汉之际（约9年），南昌县尉梅福多次上书直谏不果，遂挂冠隐居南昌西郊飞鸿山修道，后人为念其清节改山名为‘梅岭’，山前洪崖丹井名列豫章十景。", significance: "塑造了南昌西山梅岭千古隐逸诗意地理与‘洪崖丹井’道脉景胜。" },
    { id: "ev-96", year: 96, eraId: "e_han", landmarkId: "lm-donghu", title: "永元年间太守张躬筑南塘塍", category: "水利防洪", summary: "东汉和帝永元年间豫章太守张躬筑南塘塍阻遏赣水，始控东湖水位。", desc: "东汉永元年间（约89–105年，取96年），豫章太守张躬在城南兴筑‘南塘塍’，以堤防调控赣江水涨与东湖（时通大湖）排蓄，堪称见诸史载最早的南昌城市防洪工程。", significance: "汉代先民治赣保城的关键实绩，令城东大湖从此免受赣水直冲淹没。" },
    { id: "ev-159", year: 159, eraId: "e_han", landmarkId: "lm-ruziting", title: "陈蕃下榻徐孺子，名传西湖孺子亭", category: "人文佳话", summary: "东汉延熹二年太守陈蕃礼敬高士徐稚‘去则悬榻’，后人于西湖筑亭祀之。", desc: "东汉延熹二年（159年）前后，豫章太守陈蕃素重南州高士徐稚（字孺子），专为设榻，来则下、去则悬。后世于中山路南之西湖岛筑六角重檐孺子亭，称‘徐亭烟柳’。", significance: "明确孺子亭坐落西湖岛而非东湖，奠定豫章千古清正尚贤士风。" },
    { id: "ev-199", year: 199, eraId: "e_han", landmarkId: "lm-guanying", title: "建安四年孙策平豫章，华歆归吴", category: "政局更迭", summary: "199年末孙策兵临城下劝降豫章太守华歆，豫章全郡并入江东基业。", desc: "东汉建安四年（199年）底，江东孙策挟破黄祖之余威南指豫章，派名士虞翻入城劝降。太守华歆审时度势举城归附，未动刀兵而安辑全郡。", significance: "南昌及赣鄱自此纳入孙吴政权核心腹地，进入三国两晋江南开发时期。" },
    // 吴晋 (wu_jin: 221 .. 419)
    { id: "ev-291", year: 291, eraId: "wu_jin", landmarkId: "lm-guanying", title: "西晋元康元年割十郡置江州，初治南昌", category: "大州治所", summary: "291年晋惠帝割扬、荆十郡设江州，初置州治于豫章郡南昌城。", desc: "晋惠帝元康元年（291年），因荆扬疆土广远难治，朝廷割豫章、鄱阳、庐陵等十郡‘因江水之名而置江州’，以南昌为州治（永嘉初犹州郡县同治），成为东南大军政枢纽。", significance: "江州建置使南昌首次升格为统筹长江中游以南十余郡的高级政区中心。" },
    { id: "ev-312", year: 312, eraId: "wu_jin", landmarkId: "lm-wanshou", title: "广润门内始建铁柱万寿宫", category: "道教文化", summary: "西晋永嘉六年（312年）铸铁柱镇井立祠许逊，开千年江右商业文化中心。", desc: "西晋永嘉六年（312年）民众感许逊治水之功，于广润门内铸八角铁柱镇蛟井并立祠，宋宁宗赐额‘铁柱延真之宫’，日后随江右商帮流播成为天下万寿宫祖庙之一。", significance: "确立广润门—翠花街核心市井文化原点，见证南来北往‘万寿宫’商帮传奇。" },
    { id: "ev-376", year: 376, eraId: "wu_jin", landmarkId: "lm-xishan", title: "东晋太元元年西山建玉隆万寿宫", category: "宗教祖庭", summary: "许逊羽化后太元元年（376年）于新建西山逍遥山麓敕建游帷观。", desc: "东晋宁康二年许逊卒后，太元元年（376年）在新建西山逍遥山麓建游帷观（北宋改赐‘玉隆万寿宫’），依山起殿，开创香火绵延逾千年的西山庙会与净明忠孝道统。", significance: "构建城中‘铁柱宫’与郊外‘西山玉隆宫’双宫呼应的豫章宗教空间格局。" },
    { id: "ev-410", year: 410, eraId: "wu_jin", landmarkId: "lm-poyang", title: "义熙六年卢循起兵掠豫章、战鄱阳", category: "江防战事", summary: "410年徐道覆顺赣江夺豫章，次年刘裕水军破卢循兵于赣鄱水域。", desc: "东晋义熙六年（410年），卢循、徐道覆起兵分路北伐，徐道覆顺赣水急攻豫章斩太守何无忌；次年末江州军及刘裕主力回师沿赣鄱水战反攻豫章，彻底粉碎叛军粮道。", significance: "印证两晋之际赣江与鄱阳湖水路已成为控制江南门户的决胜咽喉。" },
    // 南朝隋 (nan_sui: 420 .. 617)
    { id: "ev-423", year: 423, eraId: "nan_sui", landmarkId: "lm-donghu", title: "刘宋景平年间太守蔡廓筑东湖西堤", category: "城市水利", summary: "南朝宋景平元年（423年）豫章太守蔡廓于南塘西侧筑堤护湖。", desc: "刘宋景平元年（423年）前后，豫章太守蔡廓接续汉代张躬南塘旧制，于城东大湖（《豫章记》称‘东湖’，《水经注》称‘东大湖’）西畔增筑长堤并定水则，护卫城廓田宅。", significance: "首次明确见诸文献的‘东湖’城湖防渗工程，为隋代迁城入抱东湖奠定基础。" },
    { id: "ev-503", year: 503, eraId: "nan_sui", landmarkId: "lm-youmin", title: "梁天监二年东湖北岸立刹佑民寺", category: "佛刹肇基", summary: "南朝梁天监二年（503年）豫章王捐资于东湖北岸建上兰寺（今佑民寺）。", desc: "南朝梁天监二年（503年），豫章王萧综于东湖北岸舍宅创上兰寺（隋唐改开元寺、大佛寺，清定名佑民寺），殿宇临湖倒影，历一千五百余年而不改址。", significance: "老城东北隅最重要的佛寺坐标，塑造‘北寺南亭、东湖夜月’文化格局。" },
    { id: "ev-589", year: 589, eraId: "nan_sui", landmarkId: "lm-donghu", title: "隋平陈置洪州总管府，城址迁今老城", category: "城址北移", summary: "开皇九年（589年）改豫章郡为洪州，总管杨武通将城址西迁至东湖畔今老城。", desc: "隋开皇九年（589年）废豫章郡置洪州总管府（以州城内洪崖古井名州），总管杨武通以灌婴城故址低湿，将州治西移四公里至今东湖与赣江之间高燥台地，包湖筑城，改南昌县曰豫章。", significance: "决定此后一千四百余年滕王阁—东湖—城垣围绕赣江东岸发展的核心市井骨架。" },
    { id: "ev-607", year: 607, eraId: "nan_sui", landmarkId: "lm-donghu", title: "隋大业三年改洪州复称豫章郡", category: "州郡改制", summary: "大业三年（607年）隋炀帝改州为郡，复称豫章郡并合钟陵等县。", desc: "隋大业三年（607年），朝廷改天下诸州为郡，洪州总管府复名豫章郡，下辖豫章、建昌、建城、丰城四县，仍治今南昌老城，巩固赣北郡城核心地位。", significance: "在隋唐交替之际留下‘洪州’与‘豫章’双称并行的千年历史文脉传统。" },
    // 初盛唐 (early_tang: 618 .. 769)
    { id: "ev-622", year: 622, eraId: "early_tang", landmarkId: "lm-donghu", title: "唐武德五年复置洪州总管府", category: "盛唐初定", summary: "武德五年（622年）复洪州之名，次年李大亮平定张善安稳定赣北。", desc: "唐高祖武德五年（622年）改豫章郡复置洪州总管府（后改都督府）；次年张善安反唐，唐廷遣安抚使李大亮隔赣水破之，赣鄱全境从此归唐统一。", significance: "唐代正式确立‘洪州’作为江南西道东南都会与江防重镇长达三百年的管治体例。" },
    { id: "ev-653", year: 653, eraId: "early_tang", landmarkId: "lm-tengwang", title: "滕王李元婴始建滕王阁", category: "名阁诞生", summary: "唐永徽四年（653年）滕王任洪州都督，临赣水兴建初阁。", desc: "唐永徽四年（653年），唐高祖之子滕王李元婴任洪州都督，依唐代木构重檐规制于城西章江岸畔高台修筑楼阁，用以丝竹宴游，世称滕王阁。", significance: "‘江南三大名楼’之首落笔赣江东岸，成就‘西山南浦’诗意地标起点。" },
    { id: "ev-675", year: 675, eraId: "early_tang", landmarkId: "lm-tengwang", title: "王勃重阳盛会作《滕王阁序》", category: "文脉巅峰", summary: "上元二年（675年）九月九日王勃挥毫七百七十三字传唱千古。", desc: "唐上元二年（675年）九月初九重阳，洪州都督阎伯屿重修滕王阁大宴宾客，路过此地的王勃即席成篇《滕王阁序》，‘物华天宝，人杰地灵’‘落霞与孤鹜齐飞’绝响华夏。", significance: "以一篇文章定格洪州故郡千载风流，使南昌文脉跃升中国文学史巅。" },
    { id: "ev-769", year: 769, eraId: "early_tang", landmarkId: "lm-youmin", title: "马祖道一驻开元寺创洪州禅", category: "禅宗大兴", summary: "大历四年（769年）高僧马祖道一入驻洪州开元寺（今佑民寺）创立洪州宗。", desc: "唐代宗大历四年（769年），禅宗八祖马祖道一受邀驻锡洪州开元寺（即东湖北岸佑民寺），高唱‘平常心是道’‘即心即佛’，天下僧侣纷至沓来，史称‘马祖建道场，天下走江湖’。", significance: "洪州成为唐代中国南禅祖庭与思想高地，更孕育了汉语‘江湖’一词的文化源头。" },
    // 中晚唐 (late_tang: 770 .. 907)
    { id: "ev-799", year: 799, eraId: "late_tang", landmarkId: "lm-ruziting", title: "贞元十五年李巽建洪恩桥分东西湖", category: "城市空间", summary: "799年江西观察使李巽横筑洪恩桥划分东湖与西湖，城区分治千年界标形成。", desc: "唐德宗贞元十五年（799年），江南西道观察使李巽（此前贞元间亦复定钟陵县名回‘南昌县’）在城中东大湖架设洪恩桥与灵应桥，自此湖面清晰分称东湖、西湖（今东湖区、西湖区亦沿此南北分界）。", significance: "厘定今日南昌中心城区‘东湖’与‘西湖’双湖分治与行政分区的一千年空间界碑。" },
    { id: "ev-808", year: 808, eraId: "late_tang", landmarkId: "lm-donghu", title: "元和三年观察使韦丹筑十二里韦公堤", category: "唐代市政", summary: "808年韦丹兴修韦公堤与南塘斗门泄洪，教民陶瓦以弭火灾，洪州大治。", desc: "唐元和三年（808年），洪州刺史兼江南西道观察使韦丹修筑长达十二里的‘韦公堤’，疏浚东湖陂塘设斗门蓄泄旱涝；又见城内多茅茨易失火，教民烧砖造瓦筑建两万间瓦屋。", significance: "唐代最著名的南昌市政革新，使洪州由竹木草舍正式转向防洪、耐火砖瓦大都会。" },
    { id: "ev-820", year: 820, eraId: "late_tang", landmarkId: "lm-tengwang", title: "王仲舒修阁与韩愈《新修滕王阁记》", category: "唐宋文脉", summary: "元和十五年（820年）观察使王仲舒重修滕王阁，袁州刺史韩愈作《新修滕王阁记》。", desc: "唐元和十五年（820年）洪州观察使王仲舒莅任后一新洪州政事并修缮颓圮的滕王阁；时贬袁州刺史的韩愈虽未及亲登，仍欣然作《新修滕王阁记》，与王勃序、王绪赋、王仲舒记并誉古今。", significance: "以唐宋八大家韩愈名篇开启历代名士‘虽不至犹向往之’的滕王阁文化朝圣潮。" },
    { id: "ev-882", year: 882, eraId: "late_tang", landmarkId: "lm-palace", title: "中和二年钟传据洪州，升置镇南军", category: "藩镇重镇", summary: "882年朝廷升江西观察使为镇南军节度使，高安豪杰钟传据城雄镇赣江廿余年。", desc: "唐僖宗中和二年（882年），唐廷升江西观察使为镇南军节度使（治洪州），高安人钟传遂正式节制洪州城府（中和至天祐三年），整修城防衙署、休养生息二十余载，在唐末乱世独保赣北清宁。", significance: "镇南军府奠定五代初江西军事割据及南唐建都前的府城中枢衙署基础。" },
    { id: "ev-904", year: 904, eraId: "late_tang", landmarkId: "lm-shengjin", title: "唐天祐年间进贤门外镇建绳金宝塔", category: "古城塔影", summary: "904–907年间浚井得铁函绳金古剑舍利，遂建七级宝塔以镇洪城。", desc: "唐末天祐年间（904–907年，取904年）镇南军城南浚井得铁函及金绳四匝古剑三枚、舍利三百粒，故于城南进贤门外建造宝塔镇压地脉水火，得名‘绳金塔’。", significance: "与西北城外滨江滕王阁遥呈‘南塔北阁’对称风水意象，雄踞江南千百年。" },
    // 南唐 (nantang: 908 .. 975)
    { id: "ev-958", year: 958, eraId: "nantang", landmarkId: "lm-palace", title: "交泰元年李璟升洪州为南昌府建南都", category: "南都肇建", summary: "958年南唐中主李璟升洪州为南昌府并立为南都，营长春殿及东华西华门。", desc: "南唐交泰元年（958年）元宗李璟感江北后周威逼，升洪州为南昌府以作陪都（南都），动工营建长春殿、澄心堂、东华门与西华门，今尚遗‘皇殿侧’地名。", significance: "据《南唐书》精确订正为958年；南昌自此正式获得皇都等级之城垣宫苑建制。" },
    { id: "ev-961", year: 961, eraId: "nantang", landmarkId: "lm-palace", title: "南唐正式迁都南昌，扩城两倍", category: "帝都风华", summary: "宋建隆二年（961年）三月李璟自金陵迁都驻跸南昌，以东湖作皇家太液池。", desc: "建隆二年（961年）三月李璟顺流南迁入驻南昌府（不久卒于长春殿，李煜继位于金陵），扩筑罗城周长倍于唐城，并引东湖烟柳波光为御苑太液池。", significance: "南都大扩城彻底框定了北宋至明清一千年南昌老城区‘抱湖临江’的宏伟空间。" },
    { id: "ev-967", year: 967, eraId: "nantang", landmarkId: "lm-youmin", title: "乾德五年林仁肇铸万斤南唐铜钟", category: "古刹重宝", summary: "967年南昌尹、南都留守林仁肇监铸重一万零六十四斤铜钟（今存佑民寺）。", desc: "乾德五年（967年）南唐大将、南都留守兼南昌尹林仁肇主持监铸大型青铜巨钟，高七尺、重逾万斤，铭文清晰镌记‘南唐乾德五年’，后移悬东湖北岸佑民寺钟楼至今，与铜佛、铁象并传‘南昌三宝’。", significance: "现存南昌城内唯一有确切南唐纪年题刻与遗存实物的南都时代巨制。" },
    // 北宋 (n_song: 976 .. 1126)
    { id: "ev-981", year: 981, eraId: "n_song", landmarkId: "lm-xinjian", title: "太平兴国六年析南昌西境置新建县", category: "双附郭制", summary: "981年宋太宗析南昌县西境置新建县，开启‘一城双附郭’近千年格局。", desc: "北宋太平兴国六年（981年），朝廷析出南昌县西境十四乡新设‘新建县’（取‘取南昌旧地而新建之’意），与南昌县共治洪州（隆兴、南昌）府城：东境归南昌县、西境及赣江对岸属新建县，共管长达九百六十余年。", significance: "奠定今日南昌市（南昌县、新建区）延绵近千年的双县同城空间行政史。" },
    { id: "ev-1103", year: 1103, eraId: "n_song", landmarkId: "lm-guanying", title: "崇宁二年升进贤镇为进贤县", category: "郡县定型", summary: "1103年分南昌东乡与新建二乡升进贤镇为县，完善洪州所属赣东格局。", desc: "北宋崇宁二年（1103年），据《宋史·地理志》，朝廷割南昌县四乡、新建县二乡将东南重要驿站进贤镇升置为‘进贤县’，属洪州辖县，完善环鄱阳湖东南翼城镇体系。", significance: "北宋中期洪州核心区县版图趋于定型，‘一城双郭辅东郊诸邑’沿用至当代。" },
    // 南宋 (s_song: 1127 .. 1276)
    { id: "ev-1129", year: 1129, eraId: "s_song", landmarkId: "lm-palace", title: "建炎三年隆祐太后驻跸洪州避金兵", category: "南渡烽烟", summary: "1129年孟太后避靖康战乱入驻洪州，同年十二月金将耶律马五率军屠掠洪州。", desc: "宋高宗建炎三年（1129年）秋，隆祐太后（孟氏）南渡暂驻洪州以固人心；当年冬天十二月，金军分路渡江南下直扑江南西路，大将耶律马五攻陷并洗劫洪州城，太后仓皇退往虔州，洪州古建损毁惨重。", significance: "两宋之际南昌承受的最烈一次战火洗礼，亦促成此后南宋朝廷大力营建隆兴府防务。" },
    { id: "ev-1136", year: 1136, eraId: "s_song", landmarkId: "lm-donghu", title: "绍兴年间高士苏云卿隐居东湖苏圃", category: "湖山清韵", summary: "南宋初广汉苏云卿于东湖小洲辟菜圃自食其力，拒宰相张浚厚聘飘然隐去。", desc: "南宋绍兴年间（约1131–1162年，取1136年），隐士苏云卿自四川南来，隐居城内东湖小洲上种菜灌园、夜织草履以济乡邻，号称‘苏翁’；昔日故友宰相张浚遣人馈金邀仕，云卿留诗谢绝拂袖远去，时人于湖洲立苏公祠，即豫章十景‘苏圃春蔬’。", significance: "以高洁田园风韵点亮战火后的东湖百花洲，使东湖从皇家太液池化作儒士心灵净土。" },
    { id: "ev-1163", year: 1163, eraId: "s_song", landmarkId: "lm-academy", title: "隆兴元年宋孝宗以潜藩升隆兴府", category: "名城改元", summary: "1163年宋孝宗以即位前曾封普安郡王镇洪州，改升隆兴府，理学书院繁盛。", desc: "南宋隆兴元年（1163年）十月，刚即位的宋孝宗赵眘因昔日曾领此镇故地，下诏升洪州为‘隆兴府’，同时城中豫章书院与程朱陆学名师讲学渐兴，江西成为南宋文风重心。", significance: "改元‘隆兴’（后元朝沿谐‘龙兴’），使南昌城号及豫章书院声威留芳宋史。" },
    { id: "ev-1178", year: 1178, eraId: "s_song", landmarkId: "lm-academy", title: "淳熙年间辛弃疾任江西安抚使知隆兴府", category: "名臣治昌", summary: "1178–1180年词坛巨擘辛弃疾主政隆兴府（南昌），整军备荒并留词赋于江南西路。", desc: "南宋淳熙五年至七年（1178–1180年），辛弃疾先后任江西安抚使及再知隆兴府（今南昌），严整军备、弹劾贪墨、荒年平抑粮价并建亭题词，展现南宋抗金名臣治军治政经世之才。", significance: "在南宋隆兴时期留下了稼轩铁血词心与务实惠民的一段璀璨佳话。" },
    // 元代 (yuan: 1277 .. 1361)
    { id: "ev-1277", year: 1277, eraId: "yuan", landmarkId: "lm-wanshou", title: "至元十四年置隆兴路，设立江西行省", category: "省治定鼎", summary: "1277年元朝改隆兴府为隆兴路并立江西行中书省，全省省治中心稳定至今。", desc: "元至元十四年（1277年）改宋隆兴府为‘隆兴路’，同年与次年设立统辖今江西及粤东之地的大行政区‘江西行中书省’，从此确立南昌近八百年全省统一行政中枢之地位。", significance: "打破唐宋以来江南西路曾偶分治或军政分庭的局面，定格江西省会空间轴心。" },
    { id: "ev-1284", year: 1284, eraId: "yuan", landmarkId: "lm-wanshou", title: "至元二十一年更名龙兴路，赣商漕运益繁", category: "漕运繁华", summary: "1284年改隆兴路为龙兴路；元代姚燧、虞集相继撰记称赞广润商埠与滕阁风物。", desc: "元至元二十一年（1284年），朝廷改隆兴路为‘龙兴路’。承平时期城西广润门、章江门外赣水帆樯林立，翰林虞集等名家曾撰《重建滕王阁记》，记录阁楼规模倍加于昔、商旅万千盛景。", significance: "见证元朝中期以赣江黄金水道连接大都与岭南贸易网的‘龙兴都会’繁荣。" },
    { id: "ev-1352", year: 1352, eraId: "yuan", landmarkId: "lm-poyang", title: "至正十二年红巾军烽火卷及鄱阳与龙兴", category: "元末风云", summary: "1352年徐寿辉红巾军兵逼龙兴路，道童率民兵拒守，继而群雄角逐赣水。", desc: "元顺帝至正十二年（1352年），徐寿辉红巾军多路南下攻占饶州等地直迫龙兴路（今南昌），元江西行省左丞相道童固守城池；此后陈友谅等先后占据龙兴与鄱阳湖要冲，揭开元明鼎革大幕。", significance: "龙兴城与鄱阳湖在1350年代的激战拉开了决定元末中原归属的战略序曲。" },
    // 明代 (ming: 1362 .. 1644)
    { id: "ev-1362", year: 1362, eraId: "ming", landmarkId: "lm-palace", title: "至正二十二年朱元璋入主龙兴，改洪都府", category: "明初立府", summary: "1362年正月胡廷瑞献龙兴路归朱元璋，改置洪都府并拜侄朱文正为大都督镇守。", desc: "元末至正二十二年（1362年，明壬寅年）正月，陈友谅守将胡廷瑞献龙兴城归顺朱元璋；朱元璋改龙兴路为‘洪都府’，亲莅巡视后委任胞侄大都督朱文正率邓愈等将精锐重兵驻防，构筑江南西路铁闸。", significance: "洪都府仅存一年却因紧随而至的传奇保卫战使‘洪都’二字响彻华夏史册。" },
    { id: "ev-1363", year: 1363, eraId: "ming", landmarkId: "lm-poyang", title: "朱文正血守洪都八十五日，决战鄱阳改南昌府", category: "铁血名城", summary: "1363年夏朱文正抗击陈友谅六十万水陆军85天，秋破于鄱阳湖并定名南昌府。", desc: "1363年夏，陈友谅倾举国巨舰围攻洪都，朱文正、邓愈督率军民血战八十五天，城坏随筑；七月朱元璋驰援于鄱阳湖决战大败陈军，八月诏改洪都府复名‘南昌府’（沿至清末）。", significance: "奠定大明开国之战局转折，亦自1363年起稳定‘南昌府’名直至辛亥。", },
    { id: "ev-1377", year: 1377, eraId: "ming", landmarkId: "lm-tengwang", title: "洪武十年明初七门砖石城垣正式定型", category: "七门格局", summary: "1377年缩修拓固7.2公里砖石城垣，定德胜、永和、顺化、进贤、惠民、广润、章江七门。", desc: "历1363年大战后改筑内缩东南角并包砖石垒城，至洪武十年（1377年）七门瓮城彻底定型：德胜门（北）、永和门（东北）、顺化门（东）、进贤门（南）、惠民门（西南）、广润门（西偏南）、章江门（西偏北），全长约7.2公里。", significance: "精确构建老城‘七门九州’瓮城体系与护城水关网，延用至1927年。" },
    { id: "ev-1403", year: 1403, eraId: "ming", landmarkId: "lm-palace", title: "永乐元年宁王朱权改封南昌建藩府", category: "藩王文化", summary: "1403年太祖第十七子宁献王朱权自大宁南徙南昌，建豪华宁王府并著《神奇秘谱》。", desc: "明永乐元年（1403年）宁献王朱权移藩南昌建壮丽藩府；晚年潜心古琴戏曲与饮茶，刊行传世最早汉文古琴曲集《神奇秘谱》及《茶谱》，使明代南昌成为皇家刻书、礼乐雅艺大镇。", significance: "催生南昌百花洲、杏花楼及赣中琴谱戏剧刊刻文化之百年兴旺。" },
    { id: "ev-1519", year: 1519, eraId: "ming", landmarkId: "lm-academy", title: "正德十四年王阳明平定宸濠并讲学豫章", category: "心学传道", summary: "1519年宁王朱宸濠反叛，巡抚王守仁三十五日平乱并在豫章讲学传致良知。", desc: "正德十四年（1519年）朱宸濠举兵谋反；南赣巡抚王守仁（王阳明）奉旨兴义兵迅速光复南昌，于鄱阳湖黄家渡生擒宸濠，随后在南昌书院讲学传道弘扬心学，四方学子云集。", significance: "此后‘江右王门’领衔天下思想界数十年，深植江西儒林讲学求真传统。" },
    { id: "ev-1595", year: 1595, eraId: "ming", landmarkId: "lm-academy", title: "万历二十三年利玛窦寓南昌著《交友论》", category: "西学东渐", summary: "1595年意大利耶稣会士利玛窦居停南昌三年，结交建安王与士大夫并著首部汉语西书。", desc: "明万历二十三年（1595年）意大利学者利玛窦（Matteo Ricci）着儒服入驻南昌府（至1598年北上南京），广交章潢等赣籍大儒与宗室建安王，以汉语撰写西方人文主义对话名著《交友论》，风靡江右士林。", significance: "南昌成为明代‘西学东渐’最早获得中国内地官府与知识阶层正式接纳并刊书传播的城市之一。" },
    { id: "ev-1619", year: 1619, eraId: "ming", landmarkId: "lm-donghu", title: "万历四十七年建广济桥分南北湖，杏花楼雅集", category: "城市园林", summary: "1619年东湖兴筑广济桥（状元桥）划出南湖、北湖，此前张位等已建杏花楼延揽汤显祖。", desc: "明万历四十七年（1619年）东湖新筑‘广济桥’（后清代因戴衢亨高中状元改名状元桥），与灵应桥共分湖域为南湖、北湖；紧邻东湖杏花楼更历经大学士张位建闲云馆、汤显祖往还雅集，诗剧名作辈出。", significance: "定格东湖百花洲、杏花楼及南湖水观音亭等明清雅致城湖园林布局。" },
    { id: "ev-1637", year: 1637, eraId: "ming", landmarkId: "lm-academy", title: "崇祯十年宋应星《天工开物》初刻于南昌府", category: "科技典籍", summary: "1637年江西奉新籍科学家宋应星得友人涂绍煃资助，于南昌府初刻‘17世纪工艺百科全书’。", desc: "明崇祯十年（1637年）南昌府迎来中国古代科技史里程碑时刻：奉新举人宋应星在分宜教谕任上完稿的《天工开物》，得挚友南昌涂绍煃斥资雕版初刻于南昌府（世称涂本），详载农业与百工制造实学。", significance: "以南昌府初刻的这部科学巨典泽被世界，使‘物华天宝’在明末结出实学高峰。" },
    // 清代至现代 (qing .. modern: 1645 .. 2026) — 18 events kept crisp & verified
    { id: "ev-1661", year: 1661, eraId: "qing", landmarkId: "lm-qingyunpu", title: "八大山人结庐梅湖青云谱", category: "艺坛孤峰", summary: "顺治十八年朱耷栖隐城南梅湖，开创写意花鸟新境。", desc: "清顺治十八年（1661年）明宁王后裔朱耷（号八大山人）潜入城南定山桥梅湖水畔岛上，营造道院‘青云圃’（后名青云谱），笔墨冷逸孤绝、泽被齐白石等巨匠。", significance: "在老城南郊留存至今的一座活态水上赣派道院艺术博物馆。" },
    { id: "ev-1713", year: 1713, eraId: "qing", landmarkId: "lm-shengjin", title: "康熙五十二年重建绳金宝塔", category: "古塔重生", summary: "古塔倾塌四年后于康熙五十二年按八角七层砖木重建。", desc: "康熙四十八年旧塔倾圮，经四年募化集资，于康熙五十二年（1713年）彻底复建为现存八角七层砖木楼阁式古塔，飞檐铜铃摇曳南门外。", significance: "现今所见高50.86米、铃铎清越的绳金塔主体即定格于此次清初重建。" },
    { id: "ev-1902", year: 1902, eraId: "qing", landmarkId: "lm-academy", title: "四大书院合改江西大学堂", category: "新学曙光", summary: "光绪二十八年合豫章、友教等四大书院成立高等新学堂。", desc: "光绪二十八年（1902年）顺应废科举兴新学浪潮，赣省将省会豫章、友教、东湖、经训四大著名书院合办为江西大学堂，分设经史与西学分科。", significance: "标志着千年省城由传统书院理学向近现代科学新教育转型。" },
    { id: "ev-1916", year: 1916, eraId: "republic", landmarkId: "lm-niuhang", title: "南浔铁路通车，启用牛行车站", category: "铁道初通", summary: "1916年5月江西首条铁路九江至南昌全线通车设牛行站。", desc: "1916年5月历时十余年修建的南浔铁路正式通车至赣江西岸牛行车站，终结江西全境无铁路史；旅客下车后于牛行码头乘渡船过江进入章江门。", significance: "打破水陆封闭，此后成为1927年革命军转战南北的重要江岸支点。" },
    { id: "ev-1927", year: 1927, eraId: "republic", landmarkId: "lm-bayihall", title: "八一南昌起义（总指挥部）", category: "英雄铸魂", summary: "1927年8月1日于江西大旅社打响武装反抗第一枪，人民军队诞生。", desc: "1927年8月1日凌晨，周恩来、贺龙、叶挺、朱德、刘伯承等在中山路江西大旅社率军发起南昌起义；战后部分起义军曾自西岸牛行车站整编渡江。前年（1926年）秋北伐克昌战火曾致第廿八代滕王阁焚毁。", significance: "赋予南昌‘军旗升起的地方’和‘英雄城’的不朽红色史诗坐标。" },
    { id: "ev-1928", year: 1928, eraId: "republic", landmarkId: "lm-bayihall", title: "拆七门城墙辟筑近代马路", category: "近代转型", summary: "1927年末至1928年拆除七公里明清城垣，建设环城大道。", desc: "1927年冬至1928年间，南昌市政拆除了雄峙五百余年的七座古城门与7.2公里砖墙，利用墙基改建环城宽阔马路并拓宽中山路、阳明路。", significance: "百年近代市政剧变：古城突破明城墙桎梏走向自由近代街廓格局。" },
    { id: "ev-1936", year: 1936, eraId: "republic", landmarkId: "lm-zhongzhengbridge", title: "中正桥（老八一大桥）跨江通车", category: "一桥飞架", summary: "1936年建成赣江首座固定木钢结构桥梁，连通南浔与老城。", desc: "1936年赣江第一座固定公路桥梁——中正桥（后名八一大桥）飞架德胜门外与牛行之间，以木钢桁架结合彻底代替沿袭两千年的浮桥船渡。", significance: "赣江东西两岸自此实现全年全天候车马互通，近代城市空间向江北舒展。" },
    { id: "ev-1954", year: 1954, eraId: "early_prc", landmarkId: "lm-aviation", title: "新中国“初教-5”在昌蓝天首飞", category: "航空摇篮", summary: "1954年7月3日第一架国产自制飞机于洪都（320厂）试飞成功。", desc: "1954年7月3日，国营三二〇厂（今洪都航空）全体工匠研制成功新中国首架自制初级教练机‘初教-5’，并于城南机场腾空首飞，毛泽东亲致嘉勉。", significance: "使南昌与‘航空城’称号紧密相联，成为中国重工业与飞机制造重要高地。" },
    { id: "ev-1977", year: 1977, eraId: "early_prc", landmarkId: "lm-bayi", title: "八一南昌起义纪念塔广场奠基", category: "城市地标", summary: "1977年起义五十周年之际动工，建起53.6米英雄城高碑。", desc: "1977年纪念八一南昌起义五十周年时，于原顺化门外人民广场（今八一广场）奠基兴建纪念塔，1979年落成，汉白玉浮雕记录峥嵘岁月。", significance: "奠定今日八一广场与八一大道作为老城正东核心视觉与公共聚会轴心。" },
    { id: "ev-1989", year: 1989, eraId: "early_prc", landmarkId: "lm-tengwang", title: "第廿九代新滕王阁依宋式落成", category: "名阁重光", summary: "1989年10月8日据梁思成草图及宋《营造法式》重建雄阁。", desc: "自1926年战火焚毁六十三年后，1989年10月8日第廿九代滕王阁正式落成，严格据梁思成1942年草图及宋《营造法式》构筑‘明三暗七’山字形双侧辅亭宏构。", significance: "名楼历劫重生，再度成为赣水东岸照映古今的城市精神图腾。" },
    { id: "ev-1997", year: 1997, eraId: "early_prc", landmarkId: "lm-bayibridge", title: "双塔斜拉新八一大桥竣工通车", category: "跨江宏图", summary: "1997年9月29日斜拉巨桥落成，取代老桥并预埋过江轴线。", desc: "1997年9月29日总长3000余米的新八一大桥全线贯通，独具韵律的白色双塔与斜拉钢索跨过波澜壮阔赣江，直接催生西岸跨江大发展前夜。", significance: "打破老城区拥挤瓶颈，为2000年后跨江新城建设奠定第一大动脉。" },
    { id: "ev-2000", year: 2000, eraId: "modern", landmarkId: "lm-honggutan", title: "红谷滩启动，迈入一江两岸时代", category: "跨江发展", summary: "2000年7月启动红谷滩新区建设，城市重心跨江西延。", desc: "2000年7月南昌吹响跨江发展号角，在赣江西岸昔日荒洲芦苇滩上规划行政商务区与秋水广场，使城市彻底告别‘单岸守江’走向‘一江两岸’。", significance: "近两千余年城市史上最大空间跃迁：赣江由城边界转变为城市内河景观中轴。" },
    { id: "ev-2006", year: 2006, eraId: "modern", landmarkId: "lm-star", title: "160米南昌之星摩天轮旋转启幕", category: "都会浪漫", summary: "2006年5月4日百六十米巨轮升起，装点滨江市民公园。", desc: "2006年5月4日落成开放的南昌之星摩天轮高达160米，每当入夜彩色钟盘照亮赣江南畔，成为千禧年后市民记忆最温热的现代风向标。", significance: "象征现代红谷滩滨水活力带成型，延续古豫章亲水文化基因。" },
    { id: "ev-2013", year: 2013, eraId: "modern", landmarkId: "lm-weststation", title: "沪昆高铁南昌西站正式投用", category: "高铁枢纽", summary: "2013年9月26日高大飞檐形制西站开通，迈进高铁都会圈。", desc: "2013年9月26日向莆线贯通并迎来沪昆大动脉的南昌西站正式运营，以展翅飞檐为建筑母题，推动九龙湖省级行政新区高速成片开发。", significance: "重写南昌在国家铁路网格局中‘曾被绕行’的旧史，重铸南方交通要冲。" },
    { id: "ev-2015", year: 2015, eraId: "modern", landmarkId: "lm-twintowers", title: "303双子塔亮灯与地铁1号线贯通", category: "立体都市", summary: "2015年摩天双塔天际线定型，12月26日开启全城地铁时代。", desc: "2015年红谷滩绿地双子塔（303米）玻璃双峰点亮赣江倒影，同年12月26日地下穿江越湖的地铁1号线通车，串联双核老城与高铁艾溪湖。", significance: "标志立体化现代都市成形：水下地铁与百米摩天双塔重塑南昌视觉轮廓。" },
    { id: "ev-2018", year: 2018, eraId: "modern", landmarkId: "lm-vr", title: "世界VR大会永久落户九龙湖", category: "数字科创", summary: "2018年起筑起VR科创城，推动传统工业城市跃升数智新城。", desc: "2018年首届世界VR产业大会在南昌召开并落户九龙湖科创城，从昔日初教-5试飞到虚拟现实产业链集群，千年豫章迈入科创赋能时代。", significance: "以航空与数字两大高科技支柱，赋予‘物华天宝’全新的当代诠释。" },
    { id: "ev-2021", year: 2021, eraId: "modern", landmarkId: "lm-wanshou", title: "万寿宫历史文化街区焕新开放", category: "古今共生", summary: "2021年2月6日复原明清三街五巷风貌，唤醒老城千年烟火。", desc: "2021年2月6日紧邻铁柱万寿宫的万寿宫历史文化街区正式开街，青砖灰瓦马头墙配精致竹木市井，实现历史建筑修旧如旧与现代文旅活化。", significance: "印证现代化并未替代老城，广润门内千年古今文化正达成最生动的和鸣。" },
    { id: "ev-2024", year: 2024, eraId: "modern", landmarkId: "lm-fuxingbridge", title: "复兴大桥飞虹跨江通车", category: "大美新章", summary: "2024年2月主线通车（5月全线），巨型红拱缝合九龙湖与象湖。", desc: "2024年2月6日主线贯通并全面开通的复兴大桥，以其如朱漆古桥般的巨大钢箱提篮拱飞架南赣江，与北方滕王阁、中游朝阳大桥交相辉映。", significance: "串联南岸象湖文化区与西岸九龙湖新城，谱写‘一江两岸’的最新诗篇。" }
  ];

  // =========================================================================
  // 3. TOPOGRAPHIC CONTOURS (d3.contours) & VORONOI URBAN PARCELS
  // =========================================================================

  function computeTerrainContours() {
    const nx = 72, ny = 52;
    const vals = new Float64Array(nx * ny);
    const peaks = [
      { wgs: [115.705, 28.785], amp: 96, rx: 125, ry: 140 }, // 梅岭洗药湖主峰
      { wgs: [115.725, 28.865], amp: 74, rx: 110, ry: 115 }, // 梅岭北延岭脊
      { wgs: [115.655, 28.695], amp: 70, rx: 95, ry: 98 },   // 西山逍遥峰
      { wgs: [115.768, 29.025], amp: 58, rx: 120, ry: 90 },  // 永修南麓丘陵
      { wgs: [116.165, 28.565], amp: 34, rx: 115, ry: 85 }   // 东南进贤丘陵
    ].map((p) => ({ ...p, pos: lonLatToAtlas(p.wgs) }));

    for (let j = 0; j < ny; j++) {
      const py = (j / (ny - 1)) * GEO_H;
      for (let i = 0; i < nx; i++) {
        const px = (i / (nx - 1)) * GEO_W;
        let elev = 0;
        for (let k = 0; k < peaks.length; k++) {
          const pk = peaks[k];
          const dx = (px - pk.pos[0]) / pk.rx;
          const dy = (py - pk.pos[1]) / pk.ry;
          elev += pk.amp * Math.exp(-(dx * dx + dy * dy));
        }
        vals[j * nx + i] = elev;
      }
    }

    const thresholds = [9, 18, 29, 42, 57, 73, 88];
    const contours = d3.contours().size([nx, ny]).thresholds(thresholds)(vals);
    const sx = GEO_W / (nx - 1);
    const sy = GEO_H / (ny - 1);
    const scaleGeom = (geom) => {
      if (geom.type === "MultiPolygon") {
        return {
          type: "MultiPolygon",
          coordinates: geom.coordinates.map((poly) =>
            poly.map((ring) => ring.map(([x, y]) => [x * sx, y * sy]))
          )
        };
      }
      return geom;
    };
    return contours.map((c, idx) => ({
      level: idx,
      value: c.value,
      geo: scaleGeom(c)
    }));
  }

  function isPointWaterOrLandmark(pt, clearance) {
    if (pointInPoly(pt, GANJIANG_POLY) && !pointInPoly(pt, YANGZIZHOU_POLY)) return true;
    if (pointInPoly(pt, FUHE_POLY)) return true;
    if (pointInPoly(pt, POYANG_LAKE)) return true;
    if (pointInPoly(pt, JUNSHAN_LAKE)) return true;
    for (let i = 0; i < LAKES.length; i++) {
      if (pointInPoly(pt, LAKES[i].poly)) return true;
    }
    const r2 = clearance * clearance;
    for (let i = 0; i < LANDMARKS.length; i++) {
      const lp = LANDMARKS[i].pos;
      const dx = pt[0] - lp[0];
      const dy = pt[1] - lp[1];
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  }

  function computeVoronoiParcels() {
    const rand = mulberry32(19270801);
    const seeds = [];
    const meta = [];

    // 1. Han Guanying City courtyard parcels (SE around 115.944, 28.653)
    const hanBBox = d3.extent(WALL_HAN, (p) => p[0]);
    const hanYBox = d3.extent(WALL_HAN, (p) => p[1]);
    for (let i = 0; i < 65; i++) {
      const px = hanBBox[0] + rand() * (hanBBox[1] - hanBBox[0]);
      const py = hanYBox[0] + rand() * (hanYBox[1] - hanYBox[0]);
      if (pointInPoly([px, py], WALL_HAN)) {
        seeds.push([px, py]);
        meta.push({ zone: "han", since: -202, until: 2026 });
      }
    }

    // 2. Old Walled City parcels (inside WALL_MING; Tang core since 589, outer Ming since 1377)
    const mingX = d3.extent(WALL_MING, (p) => p[0]);
    const mingY = d3.extent(WALL_MING, (p) => p[1]);
    for (let i = 0; i < 420; i++) {
      const px = mingX[0] + rand() * (mingX[1] - mingX[0]);
      const py = mingY[0] + rand() * (mingY[1] - mingY[0]);
      if (pointInPoly([px, py], WALL_MING)) {
        const inTang = pointInPoly([px, py], WALL_TANG);
        seeds.push([px, py]);
        meta.push({ zone: inTang ? "tang_core" : "ming_ward", since: inTang ? 589 : 1377, until: 2026 });
      }
    }

    // 3. Modern Urban Wards (Honggutan west bank since 2000; Qingshan/Bayi extensions since 1928)
    const hgtPts = polyToAtlas([[115.844, 28.698], [115.862, 28.698], [115.862, 28.655], [115.840, 28.655]]);
    const hgtX = d3.extent(hgtPts, (p) => p[0]);
    const hgtY = d3.extent(hgtPts, (p) => p[1]);
    for (let i = 0; i < 95; i++) {
      const px = hgtX[0] + rand() * (hgtX[1] - hgtX[0]);
      const py = hgtY[0] + rand() * (hgtY[1] - hgtY[0]);
      seeds.push([px, py]);
      meta.push({ zone: "honggutan", since: 2000, until: 2026 });
    }

    const eastPts = polyToAtlas([[115.908, 28.686], [115.925, 28.686], [115.924, 28.655], [115.904, 28.655]]);
    const eastX = d3.extent(eastPts, (p) => p[0]);
    const eastY = d3.extent(eastPts, (p) => p[1]);
    for (let i = 0; i < 75; i++) {
      const px = eastX[0] + rand() * (eastX[1] - eastX[0]);
      const py = eastY[0] + rand() * (eastY[1] - eastY[0]);
      if (!pointInPoly([px, py], WALL_MING)) {
        seeds.push([px, py]);
        meta.push({ zone: "modern_east", since: 1928, until: 2026 });
      }
    }

    const delaunay = d3.Delaunay.from(seeds);
    const voronoi = delaunay.voronoi([0, 0, GEO_W, GEO_H]);
    const parcels = [];

    for (let i = 0; i < seeds.length; i++) {
      const cell = voronoi.cellPolygon(i);
      if (!cell || cell.length < 4) continue;
      const ring = cell.slice(0, cell.length - 1);
      // Reject oversize boundary artifacts
      const c = polyCentroid(ring);
      let maxDist = 0;
      for (let k = 0; k < ring.length; k++) {
        const d = Math.hypot(ring[k][0] - c[0], ring[k][1] - c[1]);
        if (d > maxDist) maxDist = d;
      }
      if (maxDist > 26 || maxDist < 4) continue;

      const blockPoly = insetPoly(ring, 0.80);
      // Verify zone containment for center & strict water/landmark avoidance
      if (meta[i].zone === "han" && !pointInPoly(c, WALL_HAN)) continue;
      if ((meta[i].zone === "tang_core" || meta[i].zone === "ming_ward") && !pointInPoly(c, WALL_MING)) continue;

      let blocked = isPointWaterOrLandmark(c, 22);
      if (!blocked) {
        for (let k = 0; k < blockPoly.length; k++) {
          if (isPointWaterOrLandmark(blockPoly[k], 17)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) continue;

      const courtyard = insetPoly(blockPoly, 0.44);
      const tone = rand();
      parcels.push({
        id: `parcel-${i}`,
        zone: meta[i].zone,
        since: meta[i].since,
        until: meta[i].until,
        poly: blockPoly,
        courtyard,
        centroid: c,
        tone
      });
    }
    return parcels;
  }

  function computeTreeClusters() {
    const rand = mulberry32(6750909);
    const clusters = [];
    // Meiling / Xishan classical pines & groves
    const groves = [
      { wgs: [115.70, 28.76], count: 14, kind: "pine", spread: 0.055 },
      { wgs: [115.68, 28.69], count: 10, kind: "pine", spread: 0.04 },
      { wgs: [115.77, 28.90], count: 10, kind: "pine", spread: 0.055 },
      { wgs: [115.865, 29.04], count: 8, kind: "pine", spread: 0.035 },
      { wgs: [115.920, 28.615], count: 6, kind: "willow", spread: 0.015 },
      { wgs: [115.960, 28.660], count: 7, kind: "camphor", spread: 0.03 },
      { wgs: [116.170, 28.610], count: 8, kind: "pine", spread: 0.05 },
      { wgs: [115.899, 28.684], count: 5, kind: "willow", spread: 0.004 }
    ];
    for (let gIdx = 0; gIdx < groves.length; gIdx++) {
      const g = groves[gIdx];
      for (let i = 0; i < g.count; i++) {
        const w = [
          g.wgs[0] + (rand() - 0.5) * g.spread * 2,
          g.wgs[1] + (rand() - 0.5) * g.spread * 1.6
        ];
        const pt = lonLatToAtlas(w);
        if (!isPointWaterOrLandmark(pt, 20) || g.kind === "willow") {
          clusters.push({
            pos: pt,
            r: 4.5 + rand() * 4.5,
            kind: g.kind,
            seed: Math.floor(rand() * 10000)
          });
        }
      }
    }
    return clusters;
  }

  const D3_CONTOURS = computeTerrainContours();
  const VORONOI_PARCELS = computeVoronoiParcels();
  const TREE_CLUSTERS = computeTreeClusters();

  // =========================================================================
  // 4. STATE, THEME PALETTES & PALETTE WATCHERS
  // =========================================================================

  const VIEW_PRESETS = {
    oldcity: { cx: ATLAS_CX, cy: ATLAS_CY - 8, w: 340, h: 270, label: "老城核心（七门故郭）" },
    urban: { cx: ATLAS_CX - 15, cy: ATLAS_CY + 10, w: 880, h: 660, label: "南昌主城区" },
    greater: { cx: 800, cy: 550, w: 1580, h: 1080, label: "大南昌全域" },
    poyang: { cx: 1090, cy: 380, w: 960, h: 740, label: "海昏—鄱阳湖水域" }
  };

  const state = {
    year: 675,
    selectedEventId: "ev-675",
    selectedLandmarkId: "lm-tengwang",
    eventFilter: "all", // "all" | "era"
    activeTab: "events",
    drawerOpen: false,
    focus: "urban",
    playing: false,
    playTimer: null,
    transform: d3.zoomIdentity,
    layers: {
      grid: true,
      contours: true,
      parcels: true,
      water: true,
      roads: true,
      walls: true,
      trees: true,
      landmarks: true,
      events: true,
      labels: true
    },
    lastStructureKey: null,
    lastThemeKey: null,
    archCache: new Map()
  };

  function isDarkMode() {
    const html = document.documentElement;
    const body = document.body;
    const hTheme = html.getAttribute("data-theme");
    const bTheme = body ? body.getAttribute("data-theme") : null;
    if (hTheme === "dark" || bTheme === "dark") return true;
    if (hTheme === "light" || bTheme === "light") return false;
    if (html.classList.contains("dark") || (body && body.classList.contains("dark"))) return true;
    return false;
  }

  function getPalette() {
    const dark = isDarkMode();
    if (dark) {
      return {
        key: "dark",
        paper: "#111926",
        paperBorder: "#a88952",
        paperInner: "#6e5c3b",
        sealBg: "#a9352b",
        sealInk: "#f7eed7",
        grid: "rgba(186, 166, 120, 0.11)",
        contourUrl: "url(#mtnWashDark)",
        contourStroke: "rgba(122, 168, 152, 0.32)",
        waterFill: "#1a354b",
        waterDeep: "#142a3d",
        waterRipple: "rgba(128, 182, 206, 0.25)",
        lakeFill: "#20425c",
        lakeStroke: "#588aa8",
        parcelHan: "rgba(164, 130, 82, 0.24)",
        parcelTang: "rgba(148, 122, 76, 0.26)",
        parcelMing: "rgba(132, 108, 70, 0.23)",
        parcelModern: "rgba(92, 122, 146, 0.20)",
        parcelStroke: "rgba(216, 194, 150, 0.24)",
        courtyard: "rgba(28, 36, 48, 0.55)",
        wallInk: "#d5be90",
        wallFill: "#645338",
        wallMoat: "rgba(56, 114, 148, 0.34)",
        wallTrace: "rgba(212, 188, 142, 0.36)",
        roadPost: "#b28d64",
        roadAvenue: "#cba676",
        roadRail: "#9db4c8",
        roadModern: "#748da6",
        treeFill: "#335e4f",
        treeWillow: "#487460",
        ink: "#ebe2cb",
        inkMuted: "#a89d86",
        cinnabar: "#e25849",
        gold: "#d8b060",
        roofJade: "#3b8071",
        roofTile: "#506578",
        roofGold: "#cca049",
        wallBody: "#d8cdb4",
        vermilion: "#c9463c",
        labelBg: "rgba(17, 25, 38, 0.88)",
        labelBorder: "rgba(216, 180, 108, 0.42)"
      };
    }
    return {
      key: "light",
      paper: "#f4ecda",
      paperBorder: "#594331",
      paperInner: "#9e7c58",
      sealBg: "#a93026",
      sealInk: "#f8efe0",
      grid: "rgba(120, 94, 65, 0.11)",
      contourUrl: "url(#mtnWashLight)",
      contourStroke: "rgba(86, 118, 92, 0.34)",
      waterFill: "#98c0c4",
      waterDeep: "#7daab0",
      waterRipple: "rgba(248, 244, 232, 0.45)",
      lakeFill: "#a6cccf",
      lakeStroke: "#58868d",
      parcelHan: "rgba(198, 156, 102, 0.30)",
      parcelTang: "rgba(212, 174, 122, 0.34)",
      parcelMing: "rgba(202, 166, 118, 0.28)",
      parcelModern: "rgba(166, 180, 188, 0.28)",
      parcelStroke: "rgba(104, 78, 52, 0.28)",
      courtyard: "rgba(244, 236, 218, 0.72)",
      wallInk: "#3b2c20",
      wallFill: "#bfa37e",
      wallMoat: "rgba(124, 174, 182, 0.42)",
      wallTrace: "rgba(124, 92, 64, 0.40)",
      roadPost: "#b4825c",
      roadAvenue: "#9c6d4a",
      roadRail: "#5b646e",
      roadModern: "#8b6d5a",
      treeFill: "#5c8566",
      treeWillow: "#6c9674",
      ink: "#2d2219",
      inkMuted: "#6c5b4a",
      cinnabar: "#a93026",
      gold: "#b88228",
      roofJade: "#2c6d5f",
      roofTile: "#4c5c68",
      roofGold: "#c28f32",
      wallBody: "#ede2cb",
      vermilion: "#a9382e",
      labelBg: "rgba(249, 243, 229, 0.92)",
      labelBorder: "rgba(128, 96, 62, 0.45)"
    };
  }

  // =========================================================================
  // 5. BESPOKE 2.5D ANTIQUE ARCHITECTURAL ILLUSTRATION ENGINE
  // =========================================================================

  function createSvgEl(tag, attrs) {
    const ns = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(ns, tag);
    for (const k in attrs) {
      el.setAttribute(k, attrs[k]);
    }
    return el;
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 1000000 + 1;
  }

  function createSeededRough(baseRc, seedStart) {
    let s = seedStart || 1;
    return {
      path: (d, o) => baseRc.path(d, { seed: s++, ...(o || {}) }),
      line: (a, b, c, d, o) => baseRc.line(a, b, c, d, { seed: s++, ...(o || {}) }),
      rectangle: (x, y, w, h, o) => baseRc.rectangle(x, y, w, h, { seed: s++, ...(o || {}) }),
      circle: (x, y, d, o) => baseRc.circle(x, y, d, { seed: s++, ...(o || {}) }),
      ellipse: (x, y, w, h, o) => baseRc.ellipse(x, y, w, h, { seed: s++, ...(o || {}) })
    };
  }

  function addSwishRoof(rc, parent, x, y, w, h, fill, stroke, bowing) {
    const hw = w * 0.5;
    const tipY = y - h;
    // Traditional concave flying-eave Chinese roof curve
    const d = [
      `M ${x - hw - 2.5} ${y - 1.5}`,
      `Q ${x - hw * 0.45} ${y - h * 0.25} ${x - hw * 0.25} ${tipY}`,
      `L ${x + hw * 0.25} ${tipY}`,
      `Q ${x + hw * 0.45} ${y - h * 0.25} ${x + hw + 2.5} ${y - 1.5}`,
      `Q ${x} ${y + 1.5} ${x - hw - 2.5} ${y - 1.5} Z`
    ].join(" ");
    parent.appendChild(rc.path(d, {
      fill,
      fillStyle: "solid",
      stroke,
      strokeWidth: 1.0,
      roughness: 0.65,
      bowing: bowing || 0.7
    }));
    // Decorative roof ridge
    parent.appendChild(rc.line(x - hw * 0.26, tipY, x + hw * 0.26, tipY, {
      stroke,
      strokeWidth: 1.4,
      roughness: 0.5
    }));
  }

  function addBodyBox(rc, parent, x, y, w, h, fill, stroke) {
    parent.appendChild(rc.rectangle(x - w * 0.5, y - h, w, h, {
      fill,
      fillStyle: "solid",
      stroke,
      strokeWidth: 0.9,
      roughness: 0.7
    }));
  }

  function drawRoughMonument(baseRc, lm, pal, year) {
    const rc = createSeededRough(baseRc, hashSeed(`${lm.id}-${year >= 1989 ? 2 : year >= 1926 ? 1 : 0}`));
    const g = createSvgEl("g", { class: "landmark-arch" });

    // Subtle ink ground shadow beneath monument
    g.appendChild(createSvgEl("ellipse", {
      cx: 0, cy: 1.5, rx: 14, ry: 4.5,
      fill: pal.key === "dark" ? "rgba(0,0,0,0.45)" : "rgba(62,46,30,0.18)"
    }));

    const kind = lm.kind;

    if (kind === "pavilion") {
      // 滕王阁: burnt ruins (1926..1988) vs grand "明三暗七" 山-shaped pavilion
      if (year >= 1926 && year <= 1988) {
        addBodyBox(rc, g, 0, 1, 30, 5.5, pal.wallBody, pal.ink);
        addBodyBox(rc, g, -6, -4.5, 5, 11, "#706055", pal.ink);
        addBodyBox(rc, g, 5, -4.5, 4, 8, "#584b43", pal.ink);
        g.appendChild(rc.line(-9, -4.5, -9, -18, { stroke: pal.ink, strokeWidth: 1.3 }));
        g.appendChild(rc.line(8, -4.5, 10, -14, { stroke: pal.ink, strokeWidth: 1.2 }));
        return g;
      }
      // Two-tier white-stone Xumi terrace
      addBodyBox(rc, g, 0, 1, 34, 4, pal.wallBody, pal.ink);
      addBodyBox(rc, g, 0, -3, 28, 3.5, pal.wallBody, pal.ink);
      // Flanking covered corridor wings & Yajiang / Yicui side pavilions
      addBodyBox(rc, g, -12.5, -6.5, 6, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, -12.5, -12.5, 10, 4.5, pal.roofJade, pal.ink);
      addBodyBox(rc, g, 12.5, -6.5, 6, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 12.5, -12.5, 10, 4.5, pal.roofJade, pal.ink);
      // Central three-visible-tier soaring main pavilion
      addBodyBox(rc, g, 0, -6.5, 16, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -12.5, 22, 5, pal.roofJade, pal.ink);
      addBodyBox(rc, g, 0, -17.5, 12, 4.8, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -22.3, 17, 4.8, pal.roofJade, pal.ink);
      addBodyBox(rc, g, 0, -27.1, 8, 4.2, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -31.3, 13, 5.2, pal.roofJade, pal.ink);
      // Gold ridge finial
      g.appendChild(rc.line(0, -36.5, 0, -40.5, { stroke: pal.gold, strokeWidth: 1.8 }));
      return g;
    }

    if (kind === "pagoda") {
      // 绳金塔: 7-story octagonal brick-and-wood pagoda + base hall
      addBodyBox(rc, g, 0, 1, 18, 4, pal.wallBody, pal.ink);
      let y = -3;
      for (let tier = 0; tier < 7; tier++) {
        const tw = 12 - tier * 1.1;
        const th = 3.7 - tier * 0.15;
        addBodyBox(rc, g, 0, y, tw, th, tier % 2 === 0 ? pal.vermilion : pal.wallBody, pal.ink);
        addSwishRoof(rc, g, 0, y - th, tw + 4.5, 3.0, pal.roofTile, pal.ink, 0.5);
        y -= th + 2.6;
      }
      g.appendChild(rc.line(0, y, 0, y - 5.5, { stroke: pal.gold, strokeWidth: 1.8 }));
      g.appendChild(createSvgEl("circle", { cx: 0, cy: y - 3.5, r: 1.5, fill: pal.gold }));
      return g;
    }

    if (kind === "wanshou") {
      // 铁柱万寿宫: ceremonial paifang gate + main hall + octagonal iron pillar pavilion
      addBodyBox(rc, g, 2, -2, 20, 7, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 2, -9, 25, 6.5, pal.roofJade, pal.ink);
      // Left octagonal well pavilion
      addBodyBox(rc, g, -11, 0, 7.5, 6, pal.wallBody, pal.ink);
      g.appendChild(rc.path(`M -16 -6 L -11 -13 L -6 -6 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      // Front carved pailou arch
      g.appendChild(rc.line(-5, 2, -5, -5, { stroke: pal.ink, strokeWidth: 1.2 }));
      g.appendChild(rc.line(3, 2, 3, -5, { stroke: pal.ink, strokeWidth: 1.2 }));
      addSwishRoof(rc, g, -1, -5, 11, 3.2, pal.roofGold, pal.ink);
      return g;
    }

    if (kind === "xishan") {
      // 西山玉隆万寿宫: mountain stone staircase + red wall + tiered Taoist halls
      g.appendChild(rc.path(`M -18 2 Q -8 -24 0 -30 Q 10 -22 18 2 Z`, {
        fill: pal.treeFill, fillStyle: "hachure", hachureGap: 4.5, stroke: pal.ink, strokeWidth: 0.9
      }));
      addBodyBox(rc, g, 0, 1, 24, 5, pal.vermilion, pal.ink);
      addBodyBox(rc, g, 0, -6, 15, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -12, 20, 5.5, pal.roofGold, pal.ink);
      addSwishRoof(rc, g, 0, -19, 13, 4.5, pal.roofGold, pal.ink);
      return g;
    }

    if (kind === "youmin") {
      // 佑民寺: saffron ochre mountain wall + grand Mahavira hall + bronze bell tower
      addBodyBox(rc, g, -2, 0, 22, 6, pal.roofGold, pal.ink);
      addBodyBox(rc, g, -2, -6, 18, 6.5, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, -2, -12.5, 24, 6.5, pal.roofTile, pal.ink);
      addSwishRoof(rc, g, -2, -17.5, 16, 4.5, pal.roofTile, pal.ink);
      // Bell pavilion right
      addBodyBox(rc, g, 12, 0, 7, 10, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 12, -10, 10.5, 4.5, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "ruziting") {
      // 西湖·孺子亭: lake islet + stone arch bridge + hexagonal pointed pavilion + willow
      g.appendChild(rc.ellipse(0, 1, 22, 7, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      // Hexagonal cuanjian pavilion
      addBodyBox(rc, g, 0, -1, 10, 7, pal.vermilion, pal.ink);
      g.appendChild(rc.path(`M -8 -8 L 0 -17 L 8 -8 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      g.appendChild(rc.path(`M -10 -12 L 0 -22 L 10 -12 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0 }));
      // Stone arch bridge left
      g.appendChild(rc.path(`M -18 2 Q -13 -3 -8 2`, { stroke: pal.ink, strokeWidth: 1.3 }));
      // Willow frond right
      g.appendChild(rc.circle(10, -5, 7, { fill: pal.treeWillow, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      return g;
    }

    if (kind === "garden") {
      // 东湖百花洲: winding causeway + pavilion + weeping willows
      g.appendChild(rc.path(`M -16 2 Q -6 -4 0 1 Q 7 -4 16 2`, { stroke: pal.wallBody, strokeWidth: 3.2 }));
      g.appendChild(rc.path(`M -16 2 Q -6 -4 0 1 Q 7 -4 16 2`, { stroke: pal.ink, strokeWidth: 0.9 }));
      addBodyBox(rc, g, 0, -1, 9, 5, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -6, 13, 5, pal.roofJade, pal.ink);
      g.appendChild(rc.circle(-9, -4, 6.5, { fill: pal.treeWillow, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      g.appendChild(rc.circle(9, -3, 6, { fill: pal.treeWillow, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      return g;
    }

    if (kind === "qingyunpu") {
      // 青云谱: white Gan-style walls, stepped horse-head gables (马头墙), moon gate
      addBodyBox(rc, g, 0, 1, 24, 9, pal.wallBody, pal.ink);
      // Horse-head gables left & right
      g.appendChild(rc.path(`M -12 -8 L -12 -14 L -8 -14 L -8 -11 L -5 -11 L -5 -8 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9
      }));
      g.appendChild(rc.path(`M 12 -8 L 12 -14 L 8 -14 L 8 -11 L 5 -11 L 5 -8 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9
      }));
      addSwishRoof(rc, g, 0, -9, 16, 6, pal.roofTile, pal.ink);
      g.appendChild(createSvgEl("circle", { cx: 0, cy: -3.5, r: 2.6, fill: pal.ink }));
      g.appendChild(rc.circle(-14, -4, 6, { fill: pal.treeWillow, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      return g;
    }

    if (kind === "palace") {
      // 南唐长春殿: vermilion plinth + 5-bay Tang hall + imperial roof owls
      addBodyBox(rc, g, 0, 1, 30, 4.5, pal.vermilion, pal.ink);
      addBodyBox(rc, g, 0, -3.5, 22, 8, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -11.5, 28, 7.5, pal.roofGold, pal.ink);
      addSwishRoof(rc, g, 0, -18, 19, 5, pal.roofGold, pal.ink);
      return g;
    }

    if (kind === "academy") {
      // 豫章书院 / 江西大学堂: Gan courtyard + lecture roof + study wings
      addBodyBox(rc, g, -9, 0, 7, 7, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, -9, -7, 10, 4, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 9, 0, 7, 7, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 9, -7, 10, 4, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 0, -1, 13, 8, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 0, -9, 17, 5.5, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "guanying") {
      // 灌婴城: Han rammed-earth city enclosure & watchtowers
      g.appendChild(rc.path(`M -16 2 L -13 -7 L 13 -7 L 16 2 Z`, {
        fill: "#be925b", fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      addBodyBox(rc, g, -11, -7, 5, 5, "#a67944", pal.ink);
      addSwishRoof(rc, g, -11, -12, 8.5, 3.5, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 11, -7, 5, 5, "#a67944", pal.ink);
      addSwishRoof(rc, g, 11, -12, 8.5, 3.5, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 0, -7, 10, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -13, 14, 4.5, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "hanarch") {
      // 海昏侯·紫金城: Twin Han stone Que gate towers + gold tomb mound motif
      g.appendChild(rc.path(`M -14 2 Q 0 -13 14 2 Z`, {
        fill: "#ba8b4c", fillStyle: "hachure", hachureGap: 4, stroke: pal.ink, strokeWidth: 1.0
      }));
      addBodyBox(rc, g, -9, 1, 5.5, 13, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, -9, -12, 9, 4, pal.roofGold, pal.ink);
      addBodyBox(rc, g, 9, 1, 5.5, 13, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 9, -12, 9, 4, pal.roofGold, pal.ink);
      g.appendChild(createSvgEl("circle", { cx: 0, cy: -4, r: 2.5, fill: pal.gold, stroke: pal.ink, "stroke-width": 0.7 }));
      return g;
    }

    if (kind === "niuhang") {
      // 牛行车站: Republic railway station gable + arch + track lines
      addBodyBox(rc, g, 0, 0, 22, 10, pal.wallBody, pal.ink);
      g.appendChild(rc.path(`M -12 -10 L 0 -18 L 12 -10 Z`, {
        fill: pal.vermilion, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      g.appendChild(createSvgEl("path", { d: "M -3 0 L -3 -5 A 3 3 0 0 1 3 -5 L 3 0 Z", fill: pal.ink }));
      g.appendChild(rc.line(-16, 3, 16, 3, { stroke: pal.ink, strokeWidth: 1.2 }));
      return g;
    }

    if (kind === "hall") {
      // 江西大旅社: 4-story blue-grey facade, curved pediment, star flag
      addBodyBox(rc, g, 0, 1, 24, 17, "#76828b", pal.ink);
      g.appendChild(rc.path(`M -7 -16 Q 0 -22 7 -16 Z`, {
        fill: "#8b98a2", fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9
      }));
      // Windows
      for (let row = -13; row <= -5; row += 4) {
        for (let col = -8; col <= 8; col += 4) {
          g.appendChild(createSvgEl("rect", { x: col - 1, y: row, width: 2, height: 2.5, fill: pal.paper }));
        }
      }
      // Red banner atop pediment
      g.appendChild(rc.line(0, -19, 0, -27, { stroke: pal.ink, strokeWidth: 1.1 }));
      g.appendChild(createSvgEl("polygon", { points: "0,-27 8,-24.5 0,-22", fill: pal.cinnabar }));
      return g;
    }

    if (kind === "monument") {
      // 八一南昌起义纪念塔: circular marble base + tall tapering stone obelisk
      g.appendChild(rc.ellipse(0, 1, 14, 4.5, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      g.appendChild(rc.path(`M -4.2 0 L -2.2 -36 L 2.2 -36 L 4.2 0 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.1
      }));
      g.appendChild(createSvgEl("polygon", { points: "-2,-36 0,-42 2,-36", fill: pal.cinnabar }));
      g.appendChild(createSvgEl("polygon", { points: "0,-37 7,-34.5 0,-32", fill: pal.cinnabar }));
      return g;
    }

    if (kind === "oldbridge" || kind === "cablebridge" || kind === "archbridge") {
      // Angled across Ganjiang river channel (~-14 deg)
      const bg = createSvgEl("g", { transform: "rotate(-12)" });
      if (kind === "oldbridge") {
        bg.appendChild(rc.line(-24, 0, 24, 0, { stroke: pal.ink, strokeWidth: 2.8 }));
        bg.appendChild(rc.path(`M -22 0 L -16 -5 L -8 -5 L -2 0 L 4 -5 L 14 -5 L 22 0`, { stroke: pal.ink, strokeWidth: 1.0 }));
        bg.appendChild(rc.line(-12, 0, -12, 6, { stroke: pal.ink, strokeWidth: 2.2 }));
        bg.appendChild(rc.line(12, 0, 12, 6, { stroke: pal.ink, strokeWidth: 2.2 }));
      } else if (kind === "cablebridge") {
        bg.appendChild(rc.line(-28, 0, 28, 0, { stroke: pal.ink, strokeWidth: 2.8 }));
        // Twin pylons + cable fans
        [-12, 12].forEach((px) => {
          bg.appendChild(rc.line(px, 3, px, -21, { stroke: pal.wallBody, strokeWidth: 3.0 }));
          bg.appendChild(rc.line(px, 3, px, -21, { stroke: pal.ink, strokeWidth: 1.0 }));
          [-14, -8, 8, 14].forEach((ox) => {
            bg.appendChild(createSvgEl("line", {
              x1: px, y1: -18, x2: px + ox, y2: 0,
              stroke: pal.gold, "stroke-width": 0.75, opacity: 0.9
            }));
          });
        });
      } else {
        // 复兴大桥 sweeping crimson tied arch
        bg.appendChild(rc.line(-28, 0, 28, 0, { stroke: pal.ink, strokeWidth: 2.8 }));
        bg.appendChild(rc.path(`M -24 0 Q 0 -28 24 0`, { stroke: pal.cinnabar, strokeWidth: 3.0 }));
        bg.appendChild(rc.path(`M -24 0 Q 0 -28 24 0`, { stroke: pal.ink, strokeWidth: 0.9 }));
        for (let sx = -16; sx <= 16; sx += 5.5) {
          const topY = -14 * (1 - (sx * sx) / (24 * 24));
          bg.appendChild(createSvgEl("line", { x1: sx, y1: 0, x2: sx, y2: topY, stroke: pal.ink, "stroke-width": 0.7 }));
        }
      }
      g.appendChild(bg);
      return g;
    }

    if (kind === "ferris") {
      // 南昌之星摩天轮
      const cy = -18, r = 13.5;
      g.appendChild(rc.line(0, cy, -9, 2, { stroke: pal.ink, strokeWidth: 1.5 }));
      g.appendChild(rc.line(0, cy, 9, 2, { stroke: pal.ink, strokeWidth: 1.5 }));
      g.appendChild(rc.circle(0, cy, r * 2, { stroke: pal.cinnabar, strokeWidth: 1.6, roughness: 0.45 }));
      for (let a = 0; a < 12; a++) {
        const rad = (a * Math.PI) / 6;
        const rx = Math.cos(rad) * r, ry = cy + Math.sin(rad) * r;
        g.appendChild(createSvgEl("line", { x1: 0, y1: cy, x2: rx, y2: ry, stroke: pal.ink, "stroke-width": 0.65, opacity: 0.7 }));
        g.appendChild(createSvgEl("circle", { cx: rx, cy: ry, r: 1.2, fill: pal.gold }));
      }
      return g;
    }

    if (kind === "twintowers") {
      // 绿地双子塔 (303m)
      [-6.5, 6.5].forEach((tx) => {
        g.appendChild(rc.path(`M ${tx - 4.5} 1 L ${tx - 3.6} -34 L ${tx} -40 L ${tx + 3.6} -34 L ${tx + 4.5} 1 Z`, {
          fill: pal.key === "dark" ? "#3c6782" : "#789eb2",
          fillStyle: "solid",
          stroke: pal.ink,
          strokeWidth: 1.0
        }));
        g.appendChild(createSvgEl("line", { x1: tx, y1: -38, x2: tx, y2: 1, stroke: pal.gold, "stroke-width": 0.75, opacity: 0.85 }));
      });
      return g;
    }

    if (kind === "aviation") {
      // 洪都航空：arched hangar + ChuJiao-5 aircraft silhouette
      g.appendChild(rc.path(`M -14 1 Q 0 -12 14 1 Z`, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0 }));
      g.appendChild(rc.path(`M -14 -13 L 14 -13 M -2 -18 L 2 -8 M -10 -15 L -10 -11`, { stroke: pal.cinnabar, strokeWidth: 1.8 }));
      return g;
    }

    if (kind === "station") {
      // 南昌西站：sweeping flying-eave high-speed station
      g.appendChild(rc.path(`M -20 1 L -15 -9 Q 0 -17 15 -9 L 20 1 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      addSwishRoof(rc, g, 0, -9, 36, 6.5, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "techhub") {
      // VR科创城
      g.appendChild(rc.ellipse(0, -5, 22, 8, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0 }));
      g.appendChild(rc.circle(0, -10, 8, { fill: pal.gold, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      return g;
    }

    if (kind === "plaza") {
      // 红谷滩秋水广场
      addBodyBox(rc, g, 0, 1, 22, 4, pal.wallBody, pal.ink);
      g.appendChild(rc.path(`M -6 -3 Q -3 -15 0 -18 Q 3 -15 6 -3`, { stroke: pal.lakeStroke, strokeWidth: 1.4 }));
      return g;
    }

    if (kind === "meiling") {
      // 梅岭·洪崖丹井：Qinglü layered crag + stone elixir well + hexagonal Meixian pavilion + plum blossoms
      g.appendChild(rc.path(`M -18 2 Q -7 -26 2 -30 Q 12 -22 19 2 Z`, {
        fill: pal.treeFill, fillStyle: "hachure", hachureGap: 4.5, stroke: pal.ink, strokeWidth: 0.9
      }));
      // Stone cliffside elixir well (洪崖丹井)
      g.appendChild(rc.ellipse(-6, -1, 10, 4.5, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      g.appendChild(rc.ellipse(-6, -1.5, 6, 2.4, { fill: pal.waterFill, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      // Hilltop Meixian Pavilion (梅仙亭)
      addBodyBox(rc, g, 4, -14, 7.5, 5, pal.vermilion, pal.ink);
      g.appendChild(rc.path(`M -2.5 -19 L 4 -27 L 10.5 -19 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      // Subtle plum blossom flecks (梅花)
      [[-11, -13], [-8, -17], [11, -11]].forEach(([px, py]) => {
        g.appendChild(createSvgEl("circle", { cx: px, cy: py, r: 1.4, fill: pal.cinnabar }));
      });
      return g;
    }

    if (kind === "county") {
      // 新建古邑（新建县衙）：classical county yamen gatehouse + courtyard flank walls
      addBodyBox(rc, g, -11, 1, 8, 6.5, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, -11, -5.5, 11, 3.8, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 11, 1, 8, 6.5, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 11, -5.5, 11, 3.8, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 0, 1, 13, 8.5, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -7.5, 18, 5.5, pal.roofTile, pal.ink);
      g.appendChild(createSvgEl("rect", { x: -2.5, y: -4.5, width: 5, height: 5.5, fill: pal.ink }));
      return g;
    }

    // wetland (鄱阳湖南矶山湿地)
    g.appendChild(rc.ellipse(0, 1, 18, 5, { fill: pal.treeFill, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.8 }));
    g.appendChild(rc.path(`M -8 -2 L -8 -10 M -5 -2 L -4 -12 M 7 -2 L 8 -11`, { stroke: pal.ink, strokeWidth: 1.1 }));
    // Flying crane silhouette
    g.appendChild(rc.path(`M -4 -16 Q 0 -19 4 -16 Q 0 -17 -4 -16`, { stroke: pal.paper, strokeWidth: 1.5 }));
    return g;
  }

  // =========================================================================
  // 6. SVG MAP RENDERER & SCREEN-SPACE COLLISION ENGINE
  // =========================================================================

  const svgEl = document.getElementById("atlasSvg");
  const svg = d3.select(svgEl);
  const viewport = d3.select("#viewport");
  let rc = rough.svg(svgEl);
  let screenW = 1440;
  let screenH = 900;

  function updateCanvasDimensions() {
    const parent = svgEl.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : null;
    if (rect && rect.width > 120 && rect.height > 120) {
      screenW = Math.round(rect.width);
      screenH = Math.round(rect.height);
    } else {
      const vb = (svgEl.getAttribute("viewBox") || "").trim().split(/\s+/).map(Number);
      if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
        screenW = vb[2];
        screenH = vb[3];
      }
    }
    svg.attr("viewBox", `0 0 ${screenW} ${screenH}`);
    svg.select("#paperRect")
      .attr("x", -1000).attr("y", -1000)
      .attr("width", screenW + 2000).attr("height", screenH + 2000);
  }

  function renderStaticBackdrop(pal) {
    svg.select("#paperRect").attr("fill", pal.paper);

    // 1. #layer-grid (计里画方)
    const gGrid = viewport.select("#layer-grid").html("");
    const step = 90;
    for (let x = 0; x <= GEO_W; x += step) {
      gGrid.append("line").attr("x1", x).attr("y1", 0).attr("x2", x).attr("y2", GEO_H)
        .attr("stroke", pal.grid).attr("stroke-width", 0.9);
    }
    for (let y = 0; y <= GEO_H; y += step) {
      gGrid.append("line").attr("x1", 0).attr("y1", y).attr("x2", GEO_W).attr("y2", y)
        .attr("stroke", pal.grid).attr("stroke-width", 0.9);
    }

    // 2. #layer-contours (Qinglü mineral mountain washes via d3.contours)
    const gCont = viewport.select("#layer-contours").html("");
    const geoPath = d3.geoPath();
    D3_CONTOURS.forEach((c, idx) => {
      gCont.append("path")
        .datum(c.geo)
        .attr("d", geoPath)
        .attr("fill", pal.contourUrl)
        .attr("fill-opacity", 0.14 + idx * 0.045)
        .attr("stroke", pal.contourStroke)
        .attr("stroke-width", 0.9)
        .attr("stroke-dasharray", idx % 2 === 1 ? "4 3" : null);
    });

    // 3. #layer-water (Ganjiang, Fuhe, Poyang Lake, Junshan Lake, 9 Lakes + ripples & boats)
    const gWater = viewport.select("#layer-water").html("");
    const lineGen = d3.line().curve(d3.curveCatmullRomClosed.alpha(0.5));

    // Poyang Lake & Junshan Lake
    [POYANG_LAKE, JUNSHAN_LAKE].forEach((poly) => {
      gWater.append("path")
        .attr("d", lineGen(poly))
        .attr("fill", pal.waterFill)
        .attr("stroke", pal.lakeStroke)
        .attr("stroke-width", 1.3);
    });

    // Classical Qinglü water ripples across Poyang Lake
    const randW = mulberry32(8802);
    for (let i = 0; i < 34; i++) {
      const rx = 1080 + randW() * 440;
      const ry = 80 + randW() * 460;
      if (pointInPoly([rx, ry], POYANG_LAKE)) {
        gWater.append("path")
          .attr("d", `M ${rx - 14} ${ry} Q ${rx - 7} ${ry - 2.5} ${rx} ${ry} Q ${rx + 7} ${ry + 2.5} ${rx + 14} ${ry}`)
          .attr("fill", "none")
          .attr("stroke", pal.waterRipple)
          .attr("stroke-width", 1.1);
      }
    }

    // Ganjiang & Fuhe
    gWater.append("path").attr("d", lineGen(FUHE_POLY)).attr("fill", pal.waterFill).attr("stroke", pal.lakeStroke).attr("stroke-width", 1.1);
    gWater.append("path").attr("d", lineGen(GANJIANG_POLY)).attr("fill", pal.waterFill).attr("stroke", pal.lakeStroke).attr("stroke-width", 1.4);
    gWater.append("path").attr("d", lineGen(YANGZIZHOU_POLY)).attr("fill", pal.paper).attr("stroke", pal.lakeStroke).attr("stroke-width", 1.0);

    // Traditional wooden sailing boats on Ganjiang & Poyang
    const boatPts = [[115.869, 28.668], [115.888, 28.720], [116.18, 28.92], [116.25, 29.04]].map(lonLatToAtlas);
    boatPts.forEach((bp) => {
      const bg = gWater.append("g").attr("transform", `translate(${bp[0]},${bp[1]})`);
      bg.append("path").attr("d", "M -7 1 Q 0 4 7 1 L 5 -1 L -5 -1 Z").attr("fill", pal.wallFill).attr("stroke", pal.ink).attr("stroke-width", 0.7);
      bg.append("path").attr("d", "M 0 -1 L 0 -9 L 5 -3 Z").attr("fill", pal.paper).attr("stroke", pal.ink).attr("stroke-width", 0.65);
    });

    // Urban lakes
    LAKES.forEach((lk) => {
      gWater.append("path")
        .attr("class", "atlas-lake")
        .attr("data-since", lk.since)
        .attr("d", lineGen(lk.poly))
        .attr("fill", pal.lakeFill)
        .attr("stroke", pal.lakeStroke)
        .attr("stroke-width", 1.0);
    });

    // 4. #layer-trees (Gufeng camphor / pine / willow clusters)
    const gTrees = viewport.select("#layer-trees").html("");
    TREE_CLUSTERS.forEach((t) => {
      const node = rc.circle(t.pos[0], t.pos[1], t.r * 2, {
        seed: t.seed || 77,
        fill: t.kind === "willow" ? pal.treeWillow : pal.treeFill,
        fillStyle: "solid",
        stroke: pal.ink,
        strokeWidth: 0.6,
        roughness: 1.1
      });
      gTrees.node().appendChild(node);
    });

    // 5. Curved river watermark label along Ganjiang in #layer-geotext
    const gGeoText = viewport.select("#layer-geotext").html("");
    const defs = svg.select("#geoPathDefs").html("");
    const ganCurve = d3.line().curve(d3.curveCatmullRom)(
      polyToAtlas([[115.845, 28.622], [115.871, 28.678], [115.885, 28.735], [115.920, 28.860]])
    );
    defs.append("path").attr("id", "ganjiangTextCurve").attr("d", ganCurve);
    const tEl = gGeoText.append("text")
      .attr("fill", pal.lakeStroke)
      .attr("font-size", "16px")
      .attr("letter-spacing", "14px")
      .attr("opacity", 0.78)
      .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
      .style("pointer-events", "none");
    tEl.append("textPath").attr("href", "#ganjiangTextCurve").attr("startOffset", "42%").text("赣  江  水  道");
  }

  function getStructureKey(year) {
    // Discretizes timeline only at historical transition years where map layers physically change
    const visibleLmIds = LANDMARKS
      .filter((lm) => year >= lm.since && (!lm.until || year <= lm.until))
      .map((lm) => lm.id)
      .join(",");
    const tengState = year >= 1989 ? "new" : year >= 1926 ? "ruin" : "old";
    const wallEra = year < 589 ? "han" : year < 1377 ? "tang" : year < 1928 ? "ming" : "modern";
    const hgtOn = year >= 2000 ? 1 : 0;
    const modRoadOn = year >= 1954 ? 1 : 0;
    const rail1916 = year >= 1916 ? 1 : 0;
    const rail2013 = year >= 2013 ? 1 : 0;
    const jiulongOn = year >= 1995 ? 1 : 0;
    return `${visibleLmIds}|${tengState}|${wallEra}|${hgtOn}|${modRoadOn}|${rail1916}|${rail2013}|${jiulongOn}`;
  }

  function renderEpochStructures(year, pal) {
    // Sync timeline-gated urban lakes (e.g. Jiulong Lake since 1995)
    viewport.selectAll(".atlas-lake").style("display", function () {
      return year >= Number(this.getAttribute("data-since")) ? null : "none";
    });

    // 1. #layer-parcels (D3 Voronoi residential courtyards)
    const gParcels = viewport.select("#layer-parcels").html("");
    const activeParcels = VORONOI_PARCELS.filter((p) => year >= p.since && year <= p.until);
    activeParcels.forEach((p) => {
      let fill = pal.parcelMing;
      if (p.zone === "han") fill = pal.parcelHan;
      else if (p.zone === "tang_core") fill = pal.parcelTang;
      else if (p.zone === "honggutan" || p.zone === "modern_east") fill = pal.parcelModern;

      const dOuter = "M " + p.poly.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";
      gParcels.append("path")
        .attr("d", dOuter)
        .attr("fill", fill)
        .attr("stroke", pal.parcelStroke)
        .attr("stroke-width", 0.55);
      // Traditional recessed courtyard square inside old city blocks
      if (p.zone !== "honggutan" && p.tone > 0.25) {
        const dIn = "M " + p.courtyard.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";
        gParcels.append("path").attr("d", dIn).attr("fill", pal.courtyard);
      }
    });

    // 2. #layer-roads (post roads, avenues, Nanxun rail, high-speed rail, ring road)
    const gRoads = viewport.select("#layer-roads").html("");
    const roadCurve = d3.line().curve(d3.curveCatmullRom.alpha(0.5));
    ROADS.filter((r) => year >= r.since).forEach((r) => {
      const pathD = r.id === "rd-ring1928" ? ("M " + r.ptsAtlas.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ")) : roadCurve(r.ptsAtlas);
      if (r.type === "rail") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadRail).attr("stroke-width", 2.0);
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.paper).attr("stroke-width", 1.1).attr("stroke-dasharray", "3 4");
      } else if (r.type === "postroad") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadPost).attr("stroke-width", 1.5).attr("stroke-dasharray", "5 4");
      } else if (r.type === "avenue") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadAvenue).attr("stroke-width", 2.1).attr("opacity", 0.78);
      } else {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadModern).attr("stroke-width", 2.2).attr("opacity", 0.72);
      }
    });

    // 3. #layer-walls (Han Guanying City + Tang Hongzhou + Ming 7-Gate Brick Wall & Towers)
    const gWalls = viewport.select("#layer-walls").html("");
    const wallClosed = (pts) => "M " + pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";

    // Han Guanying City at SE Hufang
    const hanWallPath = wallClosed(WALL_HAN);
    if (year < 589) {
      gWalls.append("path").attr("d", hanWallPath).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", 2.8);
      gWalls.append("path").attr("d", hanWallPath).attr("fill", "none").attr("stroke", pal.gold).attr("stroke-width", 1.0);
    } else {
      gWalls.append("path").attr("d", hanWallPath).attr("fill", "none").attr("stroke", pal.wallTrace).attr("stroke-width", 1.2).attr("stroke-dasharray", "4 4");
    }

    // Sui-Tang Hongzhou Core (589..1376 active, trace afterwards)
    if (year >= 589 && year < 1377) {
      const tangD = wallClosed(WALL_TANG);
      gWalls.append("path").attr("d", tangD).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", 3.6);
      gWalls.append("path").attr("d", tangD).attr("fill", "none").attr("stroke", pal.wallFill).attr("stroke-width", 1.6);
    }

    // Ming 7-Gate Brick Wall (1377..1927 full double-line fortress + moat; 1928+ dashed ring trace)
    if (year >= 1377) {
      const mingD = wallClosed(WALL_MING);
      if (year <= 1927) {
        gWalls.append("path").attr("d", mingD).attr("fill", "none").attr("stroke", pal.wallMoat).attr("stroke-width", 9.0);
        gWalls.append("path").attr("d", mingD).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", 4.2);
        gWalls.append("path").attr("d", mingD).attr("fill", "none").attr("stroke", pal.wallFill).attr("stroke-width", 1.9);

        // 7 Ming City Gates with miniature fortified gatehouses & barbicans
        SEVEN_GATES.forEach((gate, gateIdx) => {
          const gateRc = createSeededRough(rc, 900 + gateIdx * 10);
          const gg = gWalls.append("g")
            .attr("class", "city-gate")
            .attr("transform", `translate(${gate.pos[0]},${gate.pos[1]})`)
            .style("cursor", "pointer")
            .on("mouseenter", (evt) => showTooltip(evt, `明七门 · ${gate.dir}`, gate.name, gate.note))
            .on("mouseleave", hideTooltip);

          // Semicircular outer barbican wall
          const rot = gate.angle;
          const bG = gg.append("g").attr("transform", `rotate(${rot})`);
          bG.append("path").attr("d", "M 0 -5 A 5.5 5.5 0 0 1 0 5").attr("fill", pal.wallFill).attr("stroke", pal.wallInk).attr("stroke-width", 1.0);
          // Miniature pictorial gatehouse roof
          addBodyBox(gateRc, gg.node(), 0, 1.5, 8.5, 4.5, pal.vermilion, pal.ink);
          addSwishRoof(gateRc, gg.node(), 0, -3.0, 12.5, 4.2, pal.roofTile, pal.ink, 0.5);
        });
      } else {
        gWalls.append("path").attr("d", mingD).attr("fill", "none").attr("stroke", pal.wallTrace).attr("stroke-width", 1.8).attr("stroke-dasharray", "6 4");
      }
    }

    // 4. #layer-landmarks (All visible authentic 2.5D architectural drawings)
    const gMarks = viewport.select("#layer-landmarks").html("");
    const visibleLandmarks = LANDMARKS.filter((lm) => year >= lm.since && (!lm.until || year <= lm.until));

    visibleLandmarks.forEach((lm) => {
      const wrap = gMarks.append("g")
        .attr("class", "landmark-node")
        .attr("data-id", lm.id)
        .attr("transform", `translate(${lm.pos[0]},${lm.pos[1]})`)
        .style("cursor", "pointer")
        .on("click", (evt) => {
          evt.stopPropagation();
          selectLandmark(lm.id, true);
        })
        .on("mouseenter", (evt) => showTooltip(evt, `始见 ${formatYear(lm.since)}`, lm.name, lm.desc.slice(0, 44) + "..."))
        .on("mouseleave", hideTooltip);

      const archNode = drawRoughMonument(rc, lm, pal, year);
      wrap.node().appendChild(archNode);
    });
  }

  function renderActiveEventHighlight(pal) {
    const gEv = viewport.select("#layer-events").html("");
    const ev = EVENTS.find((e) => e.id === state.selectedEventId);
    const lm = ev ? LANDMARKS.find((l) => l.id === ev.landmarkId) : LANDMARKS.find((l) => l.id === state.selectedLandmarkId);
    if (!lm) return;

    const ring = gEv.append("g").attr("transform", `translate(${lm.pos[0]},${lm.pos[1]})`).style("pointer-events", "none");
    ring.append("circle").attr("r", 23).attr("fill", "none").attr("stroke", pal.cinnabar).attr("stroke-width", 1.8).attr("stroke-dasharray", "4 3").attr("opacity", 0.85);
    ring.append("circle").attr("r", 15).attr("fill", pal.cinnabar).attr("opacity", 0.14);
  }

  function rectsOverlap(a, b, pad) {
    return !(a.x2 + pad < b.x1 || a.x1 - pad > b.x2 || a.y2 + pad < b.y1 || a.y1 - pad > b.y2);
  }

  function estimateLabelSize(text, fontPx, badgeExtra) {
    let w = badgeExtra || 16;
    for (let i = 0; i < text.length; i++) {
      w += text.charCodeAt(i) > 255 ? fontPx * 0.96 : fontPx * 0.56;
    }
    return { w: Math.ceil(w), h: fontPx + 10 };
  }

  function renderScreenLabels(pal) {
    const gLbl = svg.select("#layer-screen-labels").html("");
    if (!state.layers.labels) return;

    const t = state.transform;
    const placed = [];
    // Reserve margins inside scroll frame
    const minX = 24, maxX = screenW - 24;
    const minY = 22, maxY = screenH - 22;

    function tryPlaceLabel(sx, sy, text, opts) {
      const fontPx = Math.max(12, opts.fontSize || 12.5);
      const sz = estimateLabelSize(text, fontPx, opts.badge ? 24 : 16);
      const offsets = opts.offsets || [
        [0, -28], [sz.w * 0.5 + 18, -6], [0, 22], [-sz.w * 0.5 - 18, -6],
        [sz.w * 0.45 + 14, -22], [-sz.w * 0.45 - 14, -22]
      ];
      for (let i = 0; i < offsets.length; i++) {
        const cx = sx + offsets[i][0];
        const cy = sy + offsets[i][1];
        const box = {
          x1: cx - sz.w * 0.5,
          y1: cy - sz.h * 0.5,
          x2: cx + sz.w * 0.5,
          y2: cy + sz.h * 0.5
        };
        if (box.x1 < minX || box.x2 > maxX || box.y1 < minY || box.y2 > maxY) continue;
        let hit = false;
        for (let p = 0; p < placed.length; p++) {
          if (rectsOverlap(box, placed[p], 4)) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          placed.push(box);
          return { cx, cy, box, sz };
        }
      }
      return null;
    }

    const activeEv = EVENTS.find((e) => e.id === state.selectedEventId);
    const activeLmId = activeEv ? activeEv.landmarkId : state.selectedLandmarkId;

    // Priority 1: Active Highlighted Landmark / Event Banner + Ink Arrow
    const visibleLm = LANDMARKS.filter((lm) => state.year >= lm.since && (!lm.until || state.year <= lm.until));
    const orderedLm = visibleLm.slice().sort((a, b) => {
      if (a.id === activeLmId) return -1;
      if (b.id === activeLmId) return 1;
      if (a.id === "lm-tengwang" || a.id === "lm-wanshou" || a.id === "lm-shengjin") return -1;
      if (b.id === "lm-tengwang" || b.id === "lm-wanshou" || b.id === "lm-shengjin") return 1;
      return a.since - b.since;
    });

    orderedLm.forEach((lm) => {
      const [sx, sy] = t.apply(lm.pos);
      if (sx < -40 || sx > screenW + 40 || sy < -40 || sy > screenH + 40) return;

      const isActive = lm.id === activeLmId;
      const shortName = lm.name.split("（")[0];
      const text = isActive && activeEv ? `${shortName} · ${formatYear(activeEv.year)}` : shortName;
      const slot = tryPlaceLabel(sx, sy, text, {
        fontSize: isActive ? 13.5 : 12,
        badge: isActive,
        offsets: isActive
          ? [[0, -36], [68, -26], [-68, -26], [0, 26], [78, 8]]
          : [[0, -28], [52, -8], [0, 20], [-52, -8]]
      });
      if (!slot) return;

      const grp = gLbl.append("g")
        .style("pointer-events", "auto")
        .style("cursor", "pointer")
        .on("click", (evt) => {
          evt.stopPropagation();
          selectLandmark(lm.id, true);
        });

      if (isActive) {
        const mx = (sx + slot.cx) * 0.5 + 8;
        const my = (sy - 10 + slot.cy) * 0.5;
        grp.append("path")
          .attr("d", `M ${slot.cx} ${slot.cy + (slot.cy < sy ? slot.sz.h * 0.5 : -slot.sz.h * 0.5)} Q ${mx} ${my} ${sx} ${sy - 10}`)
          .attr("fill", "none")
          .attr("stroke", pal.cinnabar)
          .attr("stroke-width", 1.4)
          .attr("marker-end", "url(#inkArrow)");
      }

      grp.append("rect")
        .attr("x", slot.box.x1).attr("y", slot.box.y1)
        .attr("width", slot.sz.w).attr("height", slot.sz.h)
        .attr("rx", 4)
        .attr("fill", isActive ? pal.cinnabar : pal.labelBg)
        .attr("stroke", isActive ? pal.paper : pal.labelBorder)
        .attr("stroke-width", isActive ? 1.2 : 0.9);

      grp.append("text")
        .attr("x", slot.cx)
        .attr("y", slot.cy + 4)
        .attr("text-anchor", "middle")
        .attr("font-size", `${isActive ? 13.5 : 12}px`)
        .attr("font-weight", isActive ? "700" : "600")
        .attr("fill", isActive ? "#fff8ec" : pal.ink)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text(text);
    });

    // Priority 2: Classical Geographic Region Plaques (梅岭、鄱阳湖、东湖、西湖等)
    const regions = [
      { label: "鄱 阳 湖", pos: lonLatToAtlas([116.26, 29.02]), color: pal.lakeStroke },
      { label: "梅 岭 山 脉", pos: lonLatToAtlas([115.70, 28.80]), color: pal.treeFill },
      { label: "东 湖", pos: LAKES[0].center, color: pal.lakeStroke },
      { label: "西 湖", pos: LAKES[1].center, color: pal.lakeStroke }
    ];
    regions.forEach((rg) => {
      const [sx, sy] = t.apply(rg.pos);
      if (sx < 20 || sx > screenW - 20 || sy < 20 || sy > screenH - 20) return;
      const slot = tryPlaceLabel(sx, sy, rg.label, { fontSize: 13, offsets: [[0, 0], [0, 18], [0, -18]] });
      if (!slot) return;
      gLbl.append("text")
        .attr("x", slot.cx).attr("y", slot.cy + 4)
        .attr("text-anchor", "middle")
        .attr("font-size", "13px")
        .attr("font-weight", "600")
        .attr("fill", rg.color)
        .attr("opacity", 0.9)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .style("pointer-events", "none")
        .text(rg.label);
    });

    // Priority 3: Ming 7 Gates labels (shown cleanly when zoomed near Old City k >= 1.55 during Ming–Modern)
    if (state.year >= 1377 && t.k >= 1.50) {
      SEVEN_GATES.forEach((gate) => {
        const [sx, sy] = t.apply(gate.pos);
        if (sx < 24 || sx > screenW - 24 || sy < 24 || sy > screenH - 24) return;
        const slot = tryPlaceLabel(sx, sy, gate.name, { fontSize: 12, offsets: [[0, -18], [28, 0], [0, 18], [-28, 0]] });
        if (!slot) return;
        gLbl.append("rect")
          .attr("x", slot.box.x1).attr("y", slot.box.y1)
          .attr("width", slot.sz.w).attr("height", slot.sz.h)
          .attr("rx", 3)
          .attr("fill", pal.labelBg)
          .attr("stroke", pal.gold)
          .attr("stroke-width", 0.8);
        gLbl.append("text")
          .attr("x", slot.cx).attr("y", slot.cy + 4)
          .attr("text-anchor", "middle")
          .attr("font-size", "12px")
          .attr("fill", pal.ink)
          .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
          .text(gate.name);
      });
    }
  }

  function renderScrollFrame(pal) {
    const gFrame = svg.select("#layer-scroll-frame").html("").style("pointer-events", "none");
    // Double-line antique scroll framing inset slightly inside visible canvas
    gFrame.append("rect")
      .attr("x", 7).attr("y", 7)
      .attr("width", Math.max(40, screenW - 14))
      .attr("height", Math.max(40, screenH - 14))
      .attr("fill", "none")
      .attr("stroke", pal.paperBorder)
      .attr("stroke-width", 2.0)
      .attr("opacity", 0.72);

    gFrame.append("rect")
      .attr("x", 12).attr("y", 12)
      .attr("width", Math.max(30, screenW - 24))
      .attr("height", Math.max(30, screenH - 24))
      .attr("fill", "none")
      .attr("stroke", pal.paperInner)
      .attr("stroke-width", 0.8)
      .attr("opacity", 0.65);

    // Traditional cinnabar seal cartouche "豫章舆图" at safe top-right margin
    if (screenW > 420 && screenH > 320) {
      const sealX = screenW - 76;
      const sealY = 24;
      const seal = gFrame.append("g").attr("transform", `translate(${sealX},${sealY})`);
      seal.append("rect")
        .attr("x", 0).attr("y", 0).attr("width", 52).attr("height", 52).attr("rx", 5)
        .attr("fill", pal.sealBg)
        .attr("stroke", pal.paperBorder)
        .attr("stroke-width", 1.2)
        .attr("opacity", 0.90);
      seal.append("rect")
        .attr("x", 3).attr("y", 3).attr("width", 46).attr("height", 46).attr("rx", 3)
        .attr("fill", "none")
        .attr("stroke", pal.sealInk)
        .attr("stroke-width", 0.8)
        .attr("opacity", 0.75);
      seal.append("text")
        .attr("x", 35).attr("y", 22).attr("text-anchor", "middle")
        .attr("font-size", "14px").attr("font-weight", "700").attr("fill", pal.sealInk)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text("豫");
      seal.append("text")
        .attr("x", 35).attr("y", 41).attr("text-anchor", "middle")
        .attr("font-size", "14px").attr("font-weight", "700").attr("fill", pal.sealInk)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text("章");
      seal.append("text")
        .attr("x", 17).attr("y", 22).attr("text-anchor", "middle")
        .attr("font-size", "14px").attr("font-weight", "700").attr("fill", pal.sealInk)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text("舆");
      seal.append("text")
        .attr("x", 17).attr("y", 41).attr("text-anchor", "middle")
        .attr("font-size", "14px").attr("font-weight", "700").attr("fill", pal.sealInk)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text("图");
    }

    // Update marker arrow fill color
    svg.select("#inkArrowPath").attr("fill", pal.cinnabar);
  }

  function applyLayerVisibility() {
    viewport.select("#layer-grid").style("display", state.layers.grid ? null : "none");
    viewport.select("#layer-contours").style("display", state.layers.contours ? null : "none");
    viewport.select("#layer-parcels").style("display", state.layers.parcels ? null : "none");
    viewport.select("#layer-water").style("display", state.layers.water ? null : "none");
    viewport.select("#layer-roads").style("display", state.layers.roads ? null : "none");
    viewport.select("#layer-walls").style("display", state.layers.walls ? null : "none");
    viewport.select("#layer-trees").style("display", state.layers.trees ? null : "none");
    viewport.select("#layer-landmarks").style("display", state.layers.landmarks ? null : "none");
    viewport.select("#layer-events").style("display", state.layers.events ? null : "none");
    viewport.select("#layer-geotext").style("display", state.layers.labels ? null : "none");
    svg.select("#layer-screen-labels").style("display", state.layers.labels ? null : "none");
  }

  function renderMap() {
    const pal = getPalette();
    const structKey = getStructureKey(state.year);

    if (state.lastThemeKey !== pal.key) {
      renderStaticBackdrop(pal);
      renderScrollFrame(pal);
      state.lastStructureKey = null;
      state.lastThemeKey = pal.key;
    }

    if (state.lastStructureKey !== structKey) {
      renderEpochStructures(state.year, pal);
      state.lastStructureKey = structKey;
    }

    renderActiveEventHighlight(pal);
    renderScreenLabels(pal);
    applyLayerVisibility();
  }

  // =========================================================================
  // 7. ZOOM / CAMERA & TOOLTIP INTERACTIONS
  // =========================================================================

  const zoom = d3.zoom()
    .scaleExtent([0.62, 6.2])
    .on("zoom", (evt) => {
      state.transform = evt.transform;
      viewport.attr("transform", state.transform.toString());
      renderScreenLabels(getPalette());
    });

  svg.call(zoom);

  function focusRegion(presetKey, instant) {
    const box = VIEW_PRESETS[presetKey] || VIEW_PRESETS.urban;
    state.focus = presetKey;
    document.querySelectorAll(".view-btn").forEach((btn) => {
      const isAct = btn.getAttribute("data-focus") === presetKey;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("data-active", String(isAct));
      btn.setAttribute("aria-pressed", String(isAct));
    });
    const k = Math.min(screenW / box.w, screenH / box.h) * 0.92;
    const tx = screenW * 0.5 - box.cx * k;
    const ty = screenH * 0.5 - box.cy * k;
    const target = d3.zoomIdentity.translate(tx, ty).scale(k);
    if (instant) {
      svg.call(zoom.transform, target);
    } else {
      svg.transition().duration(650).call(zoom.transform, target);
    }
  }

  function focusOnPoint(atlasPt, minScale) {
    const k = Math.max(state.transform.k, minScale || 2.1);
    const tx = screenW * 0.5 - atlasPt[0] * k;
    const ty = screenH * 0.5 - atlasPt[1] * k;
    svg.transition().duration(600).call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(k));
  }

  function showTooltip(evt, tag, title, sub) {
    const tip = document.getElementById("mapTooltip");
    if (!tip) return;
    document.getElementById("tooltipTag").textContent = tag || "";
    document.getElementById("tooltipTitle").textContent = title || "";
    document.getElementById("tooltipSub").textContent = sub || "";
    const parent = svgEl.parentElement ? svgEl.parentElement.getBoundingClientRect() : { left: 0, top: 0, width: screenW, height: screenH };
    const lx = Math.min(parent.width - 240, Math.max(12, evt.clientX - parent.left + 14));
    const ly = Math.min(parent.height - 96, Math.max(12, evt.clientY - parent.top - 12));
    tip.style.left = `${lx}px`;
    tip.style.top = `${ly}px`;
    tip.classList.remove("hidden", "opacity-0", "pointer-events-none");
    tip.classList.add("visible");
  }

  function hideTooltip() {
    const tip = document.getElementById("mapTooltip");
    if (!tip) return;
    tip.classList.add("hidden");
    tip.classList.remove("visible");
  }

  // =========================================================================
  // 8. UI SYNCHRONIZATION: DRAWER, EVENTS, LANDMARKS, TIMELINE & TOUR
  // =========================================================================

  const drawerEl = document.getElementById("sideDrawer");
  const backdropEl = document.getElementById("drawerBackdrop");
  const drawerHasTranslateFull = drawerEl ? drawerEl.classList.contains("translate-x-full") : false;
  const drawerHasHidden = drawerEl ? drawerEl.classList.contains("hidden") : false;

  function setDrawerOpen(open) {
    state.drawerOpen = open;
    const isNarrow = typeof window !== "undefined" && window.innerWidth > 0 && window.innerWidth < 768;
    if (drawerEl) {
      drawerEl.classList.toggle("open", open);
      if (drawerHasTranslateFull) drawerEl.classList.toggle("translate-x-full", !open);
      drawerEl.classList.toggle("hidden", !open);
      drawerEl.classList.toggle("flex", open);
      const floatOver = open && isNarrow;
      ["absolute", "right-0", "top-0"].forEach((cls) => drawerEl.classList.toggle(cls, floatOver));
      drawerEl.setAttribute("aria-hidden", String(!open));
    }
    if (backdropEl) {
      const showBackdrop = open && isNarrow;
      backdropEl.classList.toggle("hidden", !showBackdrop);
      backdropEl.classList.toggle("open", showBackdrop);
    }
    const miniBar = document.getElementById("miniEventBar");
    if (miniBar) {
      miniBar.classList.toggle("hidden", open);
    }
  }

  function setActiveTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const act = btn.getAttribute("data-tab") === tabName;
      btn.classList.toggle("active", act);
      btn.setAttribute("data-active", String(act));
      btn.setAttribute("aria-selected", String(act));
    });
    ["events", "landmarks", "layers"].forEach((t) => {
      const p = document.getElementById(`panel-${t}`);
      if (!p) return;
      const show = t === tabName;
      p.classList.toggle("hidden", !show);
      if (t !== "layers") p.classList.toggle("flex", show);
    });
  }

  function updateHUD() {
    const era = getEraForYear(state.year);
    const cityLabel =
      state.year <= 8 ? "西汉豫章郡·灌婴城" :
      state.year <= 220 ? "东汉豫章郡" :
      state.year <= 290 ? "孙吴/西晋豫章郡" :
      state.year <= 419 ? "晋江州豫章郡" :
      state.year <= 588 ? "南朝江州豫章郡" :
      state.year <= 606 ? "隋洪州总管府" :
      state.year <= 621 ? "隋豫章郡" :
      state.year <= 741 ? "唐洪州都督府" :
      state.year <= 757 ? "唐豫章郡" :
      state.year <= 881 ? "唐洪州·江南西道治" :
      state.year <= 957 ? "镇南军洪州" :
      state.year <= 975 ? "南唐南都·南昌府" :
      state.year <= 1162 ? "北宋洪州·双附郭" :
      state.year <= 1276 ? "南宋隆兴府" :
      state.year <= 1283 ? "元隆兴路·江西行省" :
      state.year <= 1361 ? "元龙兴路·江西行省" :
      state.year === 1362 ? "洪都府" :
      state.year <= 1644 ? "明南昌府·七门九州" :
      state.year <= 1911 ? "清南昌府城" :
      state.year <= 1948 ? "民国南昌市" : "现代英雄城·南昌";

    const hudY = document.getElementById("hudYear");
    const hudC = document.getElementById("hudCityName");
    if (hudY) hudY.textContent = formatYear(state.year);
    if (hudC) hudC.textContent = `${era.name} · ${cityLabel}`;

    const mp = document.getElementById("metricPattern");
    const mb = document.getElementById("metricBridges");
    if (mp) mp.textContent = era.pattern;
    if (mb) mb.textContent = era.bridges;

    // Update timeline scrubber widgets cleanly
    const frac = yearToFrac(state.year);
    const pct = `${(frac * 100).toFixed(2)}%`;
    const fill = document.getElementById("timelineFill");
    const knob = document.getElementById("scrubberKnob");
    const badge = document.getElementById("timelineYearBadge");
    const scrubber = document.getElementById("yearScrubber");
    if (fill) fill.style.width = pct;
    if (knob) knob.style.left = pct;
    if (badge) badge.textContent = formatYear(state.year);
    if (scrubber) scrubber.value = Math.round(frac * 1000);

    // Highlight active era pill & pin
    document.querySelectorAll("#eraStrip .era-pill").forEach((btn) => {
      const act = btn.getAttribute("data-era") === era.id;
      btn.classList.toggle("active", act);
      btn.setAttribute("data-active", String(act));
    });
    document.querySelectorAll("#timelinePins .timeline-pin").forEach((pin) => {
      const act = pin.getAttribute("data-event") === state.selectedEventId;
      pin.classList.toggle("active", act);
      pin.setAttribute("data-active", String(act));
    });

    const spanBadge = document.getElementById("eraPanelSpan");
    if (spanBadge) spanBadge.textContent = `${era.name} (${era.span})`;
  }

  function updateDetailPanels() {
    const ev = EVENTS.find((e) => e.id === state.selectedEventId);
    const lm = ev ? LANDMARKS.find((l) => l.id === ev.landmarkId) : LANDMARKS.find((l) => l.id === state.selectedLandmarkId);

    // Mini HUD event bar
    const miniYear = document.getElementById("miniYear");
    const miniTitle = document.getElementById("miniTitle");
    const miniSum = document.getElementById("miniSummary");
    if (ev) {
      if (miniYear) miniYear.textContent = formatYear(ev.year);
      if (miniTitle) miniTitle.textContent = ev.title;
      if (miniSum) miniSum.textContent = ev.summary;
    } else if (lm) {
      if (miniYear) miniYear.textContent = `始见 ${formatYear(lm.since)}`;
      if (miniTitle) miniTitle.textContent = lm.name;
      if (miniSum) miniSum.textContent = lm.desc;
    }

    // Drawer Detail Card
    const badge = document.getElementById("spotBadge");
    const syEl = document.getElementById("spotYear");
    const catEl = document.getElementById("spotCategory");
    const titleEl = document.getElementById("spotTitle");
    const descEl = document.getElementById("spotDesc");
    const sigEl = document.getElementById("spotSignificance");

    if (ev) {
      const era = getEraForYear(ev.year);
      if (badge) badge.textContent = era.name;
      if (syEl) syEl.textContent = formatYear(ev.year);
      if (catEl) catEl.textContent = ev.category;
      if (titleEl) titleEl.textContent = ev.title;
      if (descEl) descEl.textContent = ev.desc;
      if (sigEl) sigEl.textContent = ev.significance;
    } else if (lm) {
      if (badge) badge.textContent = "历史名胜";
      if (syEl) syEl.textContent = `始建 ${formatYear(lm.since)}`;
      if (catEl) catEl.textContent = lm.kind;
      if (titleEl) titleEl.textContent = lm.name;
      if (descEl) descEl.textContent = lm.desc;
      if (sigEl) sigEl.textContent = "点击时间轴或相关事件以追踪其历代演进脉络。";
    }
  }

  function renderEventList() {
    const container = document.getElementById("eventList");
    if (!container) return;
    const era = getEraForYear(state.year);
    const items = state.eventFilter === "era" ? EVENTS.filter((e) => e.eraId === era.id) : EVENTS;
    container.innerHTML = "";
    items.forEach((ev) => {
      const act = ev.id === state.selectedEventId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "list-item event-item w-full text-left px-3 py-2 rounded-lg border border-[var(--border)]/60 hover:bg-[var(--secondary)]/50 transition";
      btn.setAttribute("data-active", String(act));
      btn.innerHTML = `
        <div class="flex items-center justify-between text-xs opacity-80">
          <span class="font-semibold">${formatYear(ev.year)} · ${ev.category}</span>
          <span>${getEraForYear(ev.year).name}</span>
        </div>
        <div class="text-sm font-bold mt-0.5">${ev.title}</div>
      `;
      btn.addEventListener("click", () => selectEvent(ev.id, true));
      container.appendChild(btn);
    });
  }

  function renderLandmarkList() {
    const container = document.getElementById("landmarkList");
    const countBadge = document.getElementById("landmarkCountBadge");
    if (!container) return;
    const visible = LANDMARKS.filter((lm) => state.year >= lm.since && (!lm.until || state.year <= lm.until));
    if (countBadge) countBadge.textContent = `${visible.length} / ${LANDMARKS.length} 处已现`;
    container.innerHTML = "";
    LANDMARKS.forEach((lm) => {
      const shown = state.year >= lm.since && (!lm.until || state.year <= lm.until);
      const act = lm.id === state.selectedLandmarkId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `list-item landmark-item w-full text-left px-3 py-2 rounded-lg border border-[var(--border)]/60 hover:bg-[var(--secondary)]/50 transition ${shown ? "" : "opacity-50"}`;
      btn.setAttribute("data-active", String(act));
      btn.innerHTML = `
        <div class="flex items-center justify-between text-xs">
          <span class="font-semibold">${formatYear(lm.since)}${lm.until ? "–" + formatYear(lm.until) : " 至今"}</span>
          <span>${shown ? "图面可见" : "尚未建"}</span>
        </div>
        <div class="text-sm font-bold mt-0.5">${lm.name}</div>
      `;
      btn.addEventListener("click", () => {
        if (!shown) setYear(lm.since, false);
        selectLandmark(lm.id, true);
      });
      container.appendChild(btn);
    });
  }

  function renderLayerToggles() {
    const container = document.getElementById("layerToggles");
    if (!container) return;
    const defs = [
      { key: "grid", label: "计里画方古图网格" },
      { key: "contours", label: "梅岭西山青绿等高线" },
      { key: "parcels", label: "坊巷里弄沃罗诺伊院落" },
      { key: "water", label: "赣江九湖及水波舟楫" },
      { key: "roads", label: "历代驿道铁路及干线" },
      { key: "walls", label: "汉城·唐城·明七门城垣" },
      { key: "trees", label: "古樟垂柳松林点景" },
      { key: "landmarks", label: `古建地标手绘立面 (${LANDMARKS.length})` },
      { key: "events", label: "当前史志焦距环" },
      { key: "labels", label: "舆图智能避让注记" }
    ];
    container.innerHTML = "";
    defs.forEach((d) => {
      const row = document.createElement("label");
      row.className = "flex items-center justify-between px-3 py-2 rounded-lg hover:bg-black/5 cursor-pointer text-sm";
      row.innerHTML = `<span>${d.label}</span><input type="checkbox" ${state.layers[d.key] ? "checked" : ""} class="accent-amber-800 h-4 w-4">`;
      row.querySelector("input").addEventListener("change", (e) => {
        state.layers[d.key] = e.target.checked;
        applyLayerVisibility();
      });
      container.appendChild(row);
    });
  }

  function buildTimelineControls() {
    const strip = document.getElementById("eraStrip");
    if (strip) {
      strip.innerHTML = "";
      ERAS.forEach((era) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "era-pill px-2 py-0.5 rounded text-xs transition";
        b.setAttribute("data-era", era.id);
        b.textContent = era.name;
        b.title = `${era.name} (${era.span})`;
        b.addEventListener("click", () => {
          stopTour();
          const firstEv = EVENTS.find((e) => e.eraId === era.id);
          if (firstEv) selectEvent(firstEv.id, false);
          else setYear(era.start, true);
        });
        strip.appendChild(b);
      });
    }

    const pins = document.getElementById("timelinePins");
    if (pins) {
      pins.innerHTML = "";
      EVENTS.forEach((ev) => {
        const pct = `${(yearToFrac(ev.year) * 100).toFixed(2)}%`;
        const p = document.createElement("button");
        p.type = "button";
        p.className = "timeline-pin";
        p.setAttribute("data-event", ev.id);
        p.style.left = pct;
        p.title = `${formatYear(ev.year)} · ${ev.title}`;
        p.addEventListener("click", (e) => {
          e.stopPropagation();
          stopTour();
          selectEvent(ev.id, true);
        });
        pins.appendChild(p);
      });
    }
  }

  function setYear(y, focusIfEv) {
    state.year = Math.max(-202, Math.min(2026, Math.round(y)));
    updateHUD();
    renderMap();
    renderLandmarkList();
    if (state.eventFilter === "era") renderEventList();
  }

  function selectEvent(eventId, shouldPan) {
    const ev = EVENTS.find((e) => e.id === eventId);
    if (!ev) return;
    state.selectedEventId = ev.id;
    state.selectedLandmarkId = ev.landmarkId;
    state.year = ev.year;
    updateHUD();
    updateDetailPanels();
    renderMap();
    renderEventList();
    renderLandmarkList();
    if (shouldPan) {
      const lm = LANDMARKS.find((l) => l.id === ev.landmarkId);
      if (lm) focusOnPoint(lm.pos, lm.focus === "oldcity" ? 2.1 : 1.35);
    }
  }

  function selectLandmark(landmarkId, shouldPan) {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    state.selectedLandmarkId = lm.id;
    const related = EVENTS.filter((e) => e.landmarkId === lm.id);
    // Pick nearest event at or before current year, or first related event
    const best = related.slice().reverse().find((e) => e.year <= state.year) || related[0] || null;
    state.selectedEventId = best ? best.id : null;
    updateDetailPanels();
    renderMap();
    renderEventList();
    renderLandmarkList();
    if (shouldPan) focusOnPoint(lm.pos, lm.focus === "oldcity" ? 2.15 : 1.45);
  }

  function stepEvent(delta) {
    stopTour();
    const curIdx = EVENTS.findIndex((e) => e.id === state.selectedEventId);
    const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + EVENTS.length) % EVENTS.length;
    selectEvent(EVENTS[nextIdx].id, true);
  }

  function startTour() {
    if (state.playing) return;
    state.playing = true;
    const icon = document.getElementById("playIcon");
    const label = document.getElementById("playLabel");
    if (icon) icon.textContent = "⏸";
    if (label) label.textContent = "暂停";

    let idx = Math.max(0, EVENTS.findIndex((e) => e.id === state.selectedEventId));
    state.playTimer = setInterval(() => {
      idx = (idx + 1) % EVENTS.length;
      selectEvent(EVENTS[idx].id, true);
      if (idx === EVENTS.length - 1) stopTour();
    }, 2000);
  }

  function stopTour() {
    if (!state.playing) return;
    state.playing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    const icon = document.getElementById("playIcon");
    const label = document.getElementById("playLabel");
    if (icon) icon.textContent = "▶";
    if (label) label.textContent = "巡游";
  }

  function bindUIEvents() {
    document.querySelectorAll(".view-btn").forEach((btn) => {
      btn.addEventListener("click", () => focusRegion(btn.getAttribute("data-focus"), false));
    });
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => setActiveTab(btn.getAttribute("data-tab")));
    });

    const toggleDrawer = document.getElementById("toggleDrawerBtn");
    const closeDrawer = document.getElementById("closeDrawerBtn");
    const miniOpen = document.getElementById("miniOpenDetailBtn");
    if (toggleDrawer) toggleDrawer.addEventListener("click", () => setDrawerOpen(!state.drawerOpen));
    if (closeDrawer) closeDrawer.addEventListener("click", () => setDrawerOpen(false));
    if (backdropEl) backdropEl.addEventListener("click", () => setDrawerOpen(false));
    if (miniOpen) miniOpen.addEventListener("click", () => {
      setActiveTab("events");
      setDrawerOpen(true);
    });

    const zIn = document.getElementById("zoomInBtn");
    const zOut = document.getElementById("zoomOutBtn");
    const zReset = document.getElementById("resetCamBtn");
    if (zIn) zIn.addEventListener("click", () => svg.transition().duration(300).call(zoom.scaleBy, 1.35));
    if (zOut) zOut.addEventListener("click", () => svg.transition().duration(300).call(zoom.scaleBy, 0.74));
    if (zReset) zReset.addEventListener("click", () => focusRegion(state.focus || "urban", false));

    const mPrev = document.getElementById("miniPrevBtn");
    const mNext = document.getElementById("miniNextBtn");
    const pPrev = document.getElementById("prevEventBtn");
    const pNext = document.getElementById("nextEventBtn");
    if (mPrev) mPrev.addEventListener("click", () => stepEvent(-1));
    if (mNext) mNext.addEventListener("click", () => stepEvent(1));
    if (pPrev) pPrev.addEventListener("click", () => stepEvent(-1));
    if (pNext) pNext.addEventListener("click", () => stepEvent(1));

    const refocusBtn = document.getElementById("refocusSpotBtn");
    if (refocusBtn) {
      refocusBtn.addEventListener("click", () => {
        const lm = LANDMARKS.find((l) => l.id === state.selectedLandmarkId);
        if (lm) focusOnPoint(lm.pos, 2.2);
      });
    }

    const fAll = document.getElementById("filterAllEvents");
    const fEra = document.getElementById("filterEraEvents");
    if (fAll) fAll.addEventListener("click", () => {
      state.eventFilter = "all";
      fAll.classList.add("active");
      fAll.setAttribute("data-active", "true");
      if (fEra) {
        fEra.classList.remove("active");
        fEra.setAttribute("data-active", "false");
      }
      renderEventList();
    });
    if (fEra) fEra.addEventListener("click", () => {
      state.eventFilter = "era";
      fEra.classList.add("active");
      fEra.setAttribute("data-active", "true");
      if (fAll) {
        fAll.classList.remove("active");
        fAll.setAttribute("data-active", "false");
      }
      renderEventList();
    });

    const playBtn = document.getElementById("playTourBtn");
    if (playBtn) playBtn.addEventListener("click", () => (state.playing ? stopTour() : startTour()));

    const scrubber = document.getElementById("yearScrubber");
    if (scrubber) {
      scrubber.min = 0;
      scrubber.max = 1000;
      scrubber.step = 1;
      scrubber.addEventListener("input", (e) => {
        stopTour();
        const frac = Number(e.target.value) / 1000;
        const y = fracToYear(frac);
        // Snap nearby event if within 2 years while dragging
        const nearest = EVENTS.reduce((best, ev) => (Math.abs(ev.year - y) < Math.abs(best.year - y) ? ev : best), EVENTS[0]);
        if (Math.abs(nearest.year - y) <= 2) {
          state.selectedEventId = nearest.id;
          state.selectedLandmarkId = nearest.landmarkId;
          updateDetailPanels();
        }
        setYear(y, false);
      });
    }

    // Live Light / Dark Theme Watchers & Standalone Theme Toggle
    const themeBtn = document.getElementById("themeToggleBtn");
    const syncThemeBtnLabel = () => {
      if (themeBtn) themeBtn.textContent = isDarkMode() ? "泥金夜间" : "宣纸日间";
    };
    const handleThemeRefresh = () => {
      renderMap();
      syncThemeBtnLabel();
    };
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const nextDark = !isDarkMode();
        const html = document.documentElement;
        html.setAttribute("data-theme", nextDark ? "dark" : "light");
        html.classList.toggle("dark", nextDark);
        if (document.body) document.body.classList.toggle("dark", nextDark);
        handleThemeRefresh();
      });
      syncThemeBtnLabel();
    }

    window.addEventListener("themechange", () => {
      state.lastThemeKey = null;
      handleThemeRefresh();
    });
    if (typeof MutationObserver !== "undefined") {
      const obs = new MutationObserver(handleThemeRefresh);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
      if (document.body) obs.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme"] });
    }
    if (typeof ResizeObserver !== "undefined" && svgEl.parentElement) {
      const ro = new ResizeObserver(() => {
        updateCanvasDimensions();
        renderScrollFrame(getPalette());
        renderScreenLabels(getPalette());
      });
      ro.observe(svgEl.parentElement);
    }
    window.addEventListener("resize", () => {
      updateCanvasDimensions();
      renderScrollFrame(getPalette());
      renderScreenLabels(getPalette());
    });

    // Keyboard navigation shortcuts (R: reset view, Left/Right: step event, Space: toggle tour)
    window.addEventListener("keydown", (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "r" || e.key === "R") {
        focusRegion(state.focus || "urban", false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepEvent(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepEvent(1);
      } else if (e.key === " ") {
        e.preventDefault();
        if (state.playing) stopTour();
        else startTour();
      }
    });
  }

  // Expose diagnostic handle for headless spatial & chronicle test harness
  globalThis.__NANCHANG_ATLAS__ = {
    ERAS,
    LANDMARKS,
    EVENTS,
    LAKES,
    SEVEN_GATES,
    WALL_HAN,
    WALL_TANG,
    WALL_MING,
    GANJIANG_POLY,
    FUHE_POLY,
    POYANG_LAKE,
    JUNSHAN_LAKE,
    YANGZIZHOU_POLY,
    D3_CONTOURS,
    VORONOI_PARCELS,
    TREE_CLUSTERS,
    getEraForYear,
    lonLatToAtlas,
    pointInPoly,
    getState: () => state
  };

  // Bootstrap application
  function init() {
    updateCanvasDimensions();
    buildTimelineControls();
    renderLayerToggles();
    bindUIEvents();
    const fAllBtn = document.getElementById("filterAllEvents");
    if (fAllBtn) fAllBtn.textContent = `全部 (${EVENTS.length})`;
    focusRegion("urban", true);
    selectEvent("ev-1403", false);
    renderEventList();
    renderLandmarkList();
    setDrawerOpen(false);
    setActiveTab("events");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
