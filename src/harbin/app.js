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
  const CENTER_LON = 126.640;
  const CENTER_LAT = 45.768;
  const ATLAS_CX = 720;
  const ATLAS_CY = 545;

  // Smooth monotonic radial cartographic projection:
  // Expands downtown Daoli–Nangang–Laodaowai ("Dragon Ridge") core for architectural readability
  // while smoothly framing Greater Harbin (Hulan north, Shuangcheng SW, Jin Shangjing / Acheng SE).
  function lonLatToAtlas(coord) {
    const lon = coord[0];
    const lat = coord[1];
    const dlon = lon - CENTER_LON;
    const dlat = (lat - CENTER_LAT) * 1.434; // 1 / cos(45.77 deg) aspect correction
    const r = Math.hypot(dlon, dlat);
    if (r < 1e-7) return [ATLAS_CX, ATLAS_CY];
    const R = (8800 * r) / (1 + 19 * r) + 340 * r;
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
    return `${y}年`;
  }

  // =========================================================================
  // 1. GEOGRAPHIC FEATURES (CHRONICLE & SURVEY-VERIFIED WGS84 LON/LAT)
  // =========================================================================

  // Songhua River main channel flowing WSW -> past Yangmingtan / Sun Island / Old City -> ENE
  const SONGHUA_WGS = [
    // North bank WSW -> ENE
    [126.22, 45.735], [126.36, 45.755], [126.47, 45.774], [126.525, 45.788],
    [126.555, 45.805], [126.592, 45.810], [126.625, 45.808], [126.658, 45.814],
    [126.710, 45.838], [126.760, 45.868], [126.850, 45.905], [126.980, 45.945], [127.14, 45.975],
    // South bank returning ENE -> WSW
    [127.14, 45.942], [126.980, 45.915], [126.850, 45.878], [126.760, 45.842],
    [126.705, 45.814], [126.662, 45.796], [126.634, 45.786], [126.612, 45.778],
    [126.578, 45.768], [126.540, 45.762], [126.47, 45.752], [126.36, 45.735], [126.22, 45.712]
  ];
  const SONGHUA_POLY = polyToAtlas(SONGHUA_WGS);

  // Sun Island (太阳岛) alluvial mid-river island opposite St. Sophia / Flood Tower
  const SUN_ISLAND_WGS = [
    [126.544, 45.786], [126.565, 45.800], [126.602, 45.802], [126.618, 45.792],
    [126.600, 45.780], [126.562, 45.776]
  ];
  const SUN_ISLAND_POLY = polyToAtlas(SUN_ISLAND_WGS);

  // Hulan River (呼兰河) descending NW past Hulan Town to Songhua River NE
  const HULAN_WGS = [
    [126.38, 46.02], [126.49, 45.96], [126.58, 45.918], [126.65, 45.892], [126.735, 45.862],
    [126.752, 45.855], [126.662, 45.882], [126.588, 45.907], [126.50, 45.948], [126.395, 46.012]
  ];
  const HULAN_POLY = polyToAtlas(HULAN_WGS);

  // Ashi River (阿什河 / 古称按出虎水) flowing SE Xiaoling past Jin Shangjing & Alchuka into Songhua
  const ASHI_WGS = [
    [127.10, 45.38], [127.03, 45.45], [126.982, 45.515], [126.976, 45.565],
    [126.92, 45.645], [126.85, 45.735], [126.765, 45.848],
    [126.750, 45.842], [126.835, 45.730], [126.905, 45.640], [126.960, 45.560],
    [126.968, 45.512], [127.015, 45.445], [127.082, 45.375]
  ];
  const ASHI_POLY = polyToAtlas(ASHI_WGS);

  // Majiagou Creek (马家沟河) cutting between Nangang ridge and Daowai into Songhua
  const MAJIAGOU_WGS = [
    [126.702, 45.640], [126.685, 45.695], [126.666, 45.738], [126.656, 45.768], [126.652, 45.795],
    [126.647, 45.794], [126.651, 45.766], [126.660, 45.736], [126.679, 45.693], [126.695, 45.638]
  ];
  const MAJIAGOU_POLY = polyToAtlas(MAJIAGOU_WGS);

  // Five Historic & Urban Wetlands / Lakes (non-overlapping with all 26 landmarks)
  const LAKES = [
    {
      id: "lake-sunlake",
      name: "太阳湖湿地",
      since: 1115,
      centerWgs: [126.578, 45.794],
      wgs: [
        [126.5735, 45.7960], [126.5795, 45.7965], [126.5825, 45.7940],
        [126.5810, 45.7915], [126.5745, 45.7920]
      ]
    },
    {
      id: "lake-qunli",
      name: "群力雨洪湿地",
      since: 2008,
      centerWgs: [126.540, 45.736],
      wgs: [
        [126.531, 45.743], [126.549, 45.744], [126.551, 45.734],
        [126.542, 45.728], [126.530, 45.733]
      ]
    },
    {
      id: "lake-hulanmouth",
      name: "呼兰河口湿地",
      since: 1115,
      centerWgs: [126.735, 45.892],
      wgs: [
        [126.722, 45.902], [126.748, 45.904], [126.752, 45.886],
        [126.736, 45.880], [126.720, 45.888]
      ]
    },
    {
      id: "lake-hejiagou",
      name: "何家沟湿地",
      since: 1115,
      centerWgs: [126.666, 45.718],
      wgs: [
        [126.661, 45.724], [126.671, 45.724], [126.672, 45.712],
        [126.660, 45.712]
      ]
    },
    {
      id: "lake-jinhe",
      name: "金河湾湿地",
      since: 1115,
      centerWgs: [126.470, 45.795],
      wgs: [
        [126.456, 45.805], [126.484, 45.806], [126.486, 45.788],
        [126.468, 45.784], [126.455, 45.792]
      ]
    }
  ].map((lk) => ({
    ...lk,
    poly: polyToAtlas(lk.wgs),
    center: lonLatToAtlas(lk.centerWgs)
  }));

  // Historical Fortress & Urban Enclosures
  // 1. Jin Shangjing Huiningfu (1115) twin-city ("曲尺 / 日字形" North City + South City + Palace City)
  const WALL_SHANGJING_N = polyToAtlas([
    [126.925, 45.534], [126.956, 45.535], [126.957, 45.518], [126.926, 45.517]
  ]);
  const WALL_SHANGJING_S = polyToAtlas([
    [126.929, 45.518], [126.955, 45.519], [126.954, 45.502], [126.928, 45.503]
  ]);
  const WALL_SHANGJING_PALACE = polyToAtlas([
    [126.935, 45.515], [126.949, 45.515], [126.949, 45.506], [126.935, 45.506]
  ]);

  // 2. Qing Hulan Eight-Banner Garrison Wall (1734)
  const WALL_HULAN = polyToAtlas([
    [126.570, 45.942], [126.594, 45.942], [126.594, 45.922], [126.570, 45.922]
  ]);

  // 3. Qing Alchuka Vice-Commander-in-Chief Garrison Wall (1756)
  const WALL_ALCHUKA = polyToAtlas([
    [126.935, 45.582], [126.960, 45.582], [126.960, 45.562], [126.935, 45.562]
  ]);

  // Six Historic Harbin Quarters (displayed cleanly on close-up zoom k >= 1.50 from 1898+)
  const HISTORIC_QUARTERS = [
    { id: "q-daoli", name: "道里·埠头区", wgs: [126.618, 45.774] },
    { id: "q-nangang", name: "南岗·秦家岗", wgs: [126.638, 45.748] },
    { id: "q-daowai", name: "老道外·傅家甸", wgs: [126.670, 45.784] },
    { id: "q-xiangfang", name: "香坊·老哈埠", wgs: [126.696, 45.724] },
    { id: "q-sun", name: "太阳岛江心洲", wgs: [126.582, 45.786] },
    { id: "q-songbei", name: "松北新区", wgs: [126.565, 45.828] }
  ].map((q) => ({ ...q, pos: lonLatToAtlas(q.wgs) }));

  // Historic Post Roads, Chinese Eastern Railway, Avenues & High-Speed Lines
  const ROADS = [
    { id: "rd-jinpost", type: "postroad", since: 1115, name: "金源按出虎水驿道", pts: [[126.942, 45.516], [126.948, 45.572], [126.86, 45.66], [126.690, 45.718], [126.631, 45.758]] },
    { id: "rd-qingpost", type: "postroad", since: 1734, name: "阿勒楚喀—呼兰八旗驿道", pts: [[126.948, 45.572], [126.84, 45.69], [126.74, 45.79], [126.65, 45.86], [126.582, 45.932]] },
    { id: "rd-cer-main", type: "rail", since: 1898, name: "中东铁路干线（滨洲—滨绥线）", pts: [[126.25, 45.90], [126.46, 45.845], [126.636, 45.796], [126.631, 45.758], [126.690, 45.718], [126.83, 45.64], [126.948, 45.572], [127.08, 45.48]] },
    { id: "rd-cer-south", type: "rail", since: 1899, name: "中东铁路南支线（京哈线）", pts: [[126.631, 45.758], [126.595, 45.720], [126.615, 45.650], [126.632, 45.605], [126.48, 45.53], [126.365, 45.495]] },
    { id: "rd-zhongyang", type: "avenue", since: 1898, name: "中央大街（中国大街）", pts: [[126.617, 45.777], [126.614, 45.772], [126.612, 45.768], [126.610, 45.758]] },
    { id: "rd-dazhi", type: "avenue", since: 1899, name: "东西大直街（龙脊中轴）", pts: [[126.612, 45.736], [126.629, 45.744], [126.642, 45.753], [126.658, 45.762], [126.678, 45.777]] },
    { id: "rd-jingyu", type: "avenue", since: 1905, name: "老道外靖宇街（傅家甸轴线）", pts: [[126.646, 45.778], [126.664, 45.786], [126.684, 45.792]] },
    { id: "rd-songbei", type: "modern", since: 1986, name: "松北大道—公路大桥轴", pts: [[126.545, 45.845], [126.565, 45.815], [126.586, 45.774], [126.592, 45.740]] },
    { id: "rd-yangmingtan", type: "modern", since: 2011, name: "三环路—阳明滩大桥轴", pts: [[126.525, 45.835], [126.526, 45.774], [126.540, 45.720], [126.615, 45.690]] },
    { id: "rd-hada-hsr", type: "rail", since: 2012, name: "哈大高铁—哈尔滨西站线", pts: [[126.631, 45.758], [126.595, 45.732], [126.576, 45.706], [126.510, 45.640], [126.350, 45.540]] },
    { id: "rd-metro1", type: "modern", since: 2013, name: "地铁1号线（大直街地下动脉）", pts: [[126.705, 45.790], [126.678, 45.777], [126.642, 45.753], [126.629, 45.744], [126.616, 45.715], [126.632, 45.605]] }
  ].map((r) => ({ ...r, ptsAtlas: polyToAtlas(r.pts) }));

  // =========================================================================
  // 2. HISTORICAL TIMELINE: 14 ERAS & 60 CHRONICLE-VERIFIED EVENTS
  // =========================================================================

  const ERAS = [
    { id: "jin_capital", name: "金上京建都", span: "1115–1153", start: 1115, end: 1153, weight: 0.95, pattern: "金上京会宁府·女真肇兴之都", bridges: "阿什河官渡·驿传" },
    { id: "jin_restored", name: "金源故京", span: "1154–1234", start: 1154, end: 1234, weight: 0.75, pattern: "大定复上京号·世宗巡幸故土", bridges: "按出虎水津梁" },
    { id: "yuan_ming", name: "元明边驿", span: "1235–1643", start: 1235, end: 1643, weight: 0.65, pattern: "开元路与奴儿干水陆站赤", bridges: "松花江水驿古渡" },
    { id: "early_qing", name: "清初驻防", span: "1644–1795", start: 1644, end: 1795, weight: 0.75, pattern: "呼兰城（1734）·阿勒楚喀八旗城垣", bridges: "松花江官渡船厂" },
    { id: "late_qing_pre", name: "开禁前夜", span: "1796–1897", start: 1796, end: 1897, weight: 0.75, pattern: "双城堡屯垦·呼兰放荒聚落初成", bridges: "傅家店与呼兰木渡" },
    { id: "cer_birth", name: "中东铁路", span: "1898–1904", start: 1898, end: 1904, weight: 1.05, pattern: "香坊起点·道里南岗与滨洲钢桥合龙", bridges: "1座·中东铁路松花江大桥" },
    { id: "port_plague", name: "开埠抗疫", span: "1905–1919", start: 1905, end: 1919, weight: 1.00, pattern: "滨江厅设治·傅家甸万国抗疫丰碑", bridges: "1座·滨洲铁路桥及江轮" },
    { id: "orient_paris", name: "万国建筑", span: "1920–1931", start: 1920, end: 1931, weight: 1.05, pattern: "面包石大街·索菲亚·中华巴洛克齐辉", bridges: "1座·滨洲铁路桥" },
    { id: "occupation", name: "抗争铭记", span: "1932–1945", start: 1932, end: 1945, weight: 0.80, pattern: "哈尔滨保卫战·黑土不屈抗争", bridges: "1座·铁路铁桥（汛患频警）" },
    { id: "liberation", name: "共和国长子", span: "1946–1956", start: 1946, end: 1956, weight: 0.95, pattern: "1946率先解放·哈工大哈军工重工振翼", bridges: "1座·滨洲铁路桥" },
    { id: "flood_ice", name: "抗洪冰灯", span: "1957–1977", start: 1957, end: 1977, weight: 0.95, pattern: "松花江南北城廓·防洪丰碑与首届冰灯", bridges: "1座·滨洲铁路桥" },
    { id: "reform_ice", name: "冰雪初兴", span: "1978–1999", start: 1978, end: 1999, weight: 0.95, pattern: "国际冰雪节·公路大桥与冰雪大世界诞生", bridges: "2座·滨洲桥+松花江公路大桥" },
    { id: "songbei_era", name: "松北跨江", span: "2000–2015", start: 2000, end: 2015, weight: 1.00, pattern: "一江居中松北崛起·高铁高寒地铁大剧院", bridges: "6座+ 阳明滩·松浦·四方台等" },
    { id: "dual_winter", name: "双亚冬之城", span: "2016–2026", start: 2016, end: 2026, weight: 0.90, pattern: "2025第九届亚冬会·国际冰雪文化之都", bridges: "8座+ 滨洲公园桥与全网跨江通道" }
  ];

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
    return 2025;
  }

  // 26 Bespoke Chronicle & Coordinate-Verified Harbin Landmarks
  const LANDMARKS = [
    { id: "lm-shangjing", name: "金上京会宁府遗址（白城）", since: 1115, kind: "shangjing", wgs: [126.942, 45.516], zone: "greater", focus: "jinyuan", desc: "金太祖完颜阿骨打于1115年正月在按出虎水（阿什河）畔立都，设南北双城曲尺形垣与内皇城，现为金上京历史博物馆核心遗址群。" },
    { id: "lm-alchuka", name: "阿勒楚喀副都统署（阿城）", since: 1726, kind: "yamen", wgs: [126.948, 45.572], zone: "greater", focus: "jinyuan", desc: "雍正四年置协领、乾隆二十一年（1756年）专设阿勒楚喀副都统，辖金源故地军政八旗屯防，今为哈尔滨市阿城区。" },
    { id: "lm-hulan", name: "呼兰古城与萧红故居", since: 1734, kind: "hulan", wgs: [126.582, 45.932], zone: "greater", focus: "greater", desc: "雍正十二年（1734年）建呼兰城并置城守尉，同治初改呼兰厅、光绪设府；亦为作家萧红1911年诞生地与《呼兰河传》乡土原点。" },
    { id: "lm-shuangcheng", name: "双城堡协领署（双城）", since: 1815, kind: "fort", wgs: [126.365, 45.495], zone: "greater", focus: "greater", desc: "嘉庆二十年（1815年）建置双城堡屯田旗署，迎京旗满蒙汉壮丁拓荒开屯，是哈尔滨西南重要历史城镇。" },
    { id: "lm-xiangfang", name: "香坊老哈尔滨（田家烧锅旧址）", since: 1896, kind: "oldharbin", wgs: [126.690, 45.718], zone: "urban", focus: "urban", desc: "1898年春中东铁路施工局最初立足点，围绕原田家烧锅建俄式木屋与制砖场，后来老哈尔滨由此演进为三大动力重工业基地。" },
    { id: "lm-zhongyang", name: "中央大街（面包石百年商街）", since: 1898, kind: "zhongyang", wgs: [126.612, 45.768], zone: "oldcity", focus: "oldcity", desc: "1898年始辟称“中国大街”，1924年铺装花岗岩方石（面包石）、1925年更名中央大街，75栋文艺复兴及巴洛克名楼绵延江畔。" },
    { id: "lm-daowai", name: "老道外·中华巴洛克（傅家甸）", since: 1898, kind: "baroque", wgs: [126.664, 45.786], zone: "oldcity", focus: "oldcity", desc: "1905年清廷置滨江厅治此，华商融合欧式巴洛克雕花立面（蝙蝠石榴牡丹纹饰）与中式四合院“前店后宅”，成全国最大中华巴洛克街区。" },
    { id: "lm-harbinstation", name: "哈尔滨火车站", since: 1899, kind: "hrbstation", wgs: [126.631, 45.758], zone: "oldcity", focus: "oldcity", desc: "原名松花江站，1903年成中东铁路“丁”字交汇枢纽，1909年安重根于此刺杀伊藤博文；2018年改扩建后重现经典新艺术运动立面。" },
    { id: "lm-nicholas", name: "圣尼古拉教堂旧址（红博广场）", since: 1900, kind: "nicholas", wgs: [126.642, 45.753], zone: "oldcity", focus: "oldcity", desc: "1900年建成于秦家岗“龙脊”中心的全木构井干式八角帐篷顶大教堂（俗称“喇嘛台”），1966年拆除，今为红博广场文化坐标。" },
    { id: "lm-binzhoubridge", name: "滨洲铁路桥（松花江老江桥）", since: 1901, kind: "trussbridge", wgs: [126.636, 45.796], onWater: true, zone: "oldcity", focus: "oldcity", desc: "1901年竣工的全长1015米中东铁路松花江钢桁梁桥，连接南北铁路干线逾百年，2016年转型中东铁路公园网红玻璃栈道步行桥。" },
    { id: "lm-sophia", name: "圣索菲亚教堂", since: 1907, kind: "sophia", wgs: [126.625, 45.769], zone: "oldcity", focus: "oldcity", desc: "1907年始建木构随军教堂，1923—1932年扩建为远东规模最大红砖清水拜占庭东正教堂，墨绿巨型洋葱头穹顶与白鸽共映冰雪风光。" },
    { id: "lm-sunisland", name: "太阳岛风景区", since: 1910, kind: "sunisland", wgs: [126.594, 45.792], zone: "urban", focus: "urban", desc: "镶嵌于松花江心冲积沙洲之上，清为满语‘太宜安’鱼场，20世纪初兴起避暑木屋区，1988年起长驻中国哈尔滨国际雪雕艺术博览会。" },
    { id: "lm-hit", name: "哈尔滨工业大学", since: 1920, kind: "hit", wgs: [126.629, 45.744], zone: "oldcity", focus: "oldcity", desc: "前身为1920年10月17日创立的“哈尔滨中俄工业学校”，以俄式新艺术建筑与主楼苏式尖顶著称，新中国重要航天与工程重镇。" },
    { id: "lm-jile", name: "极乐寺（七级宝塔）", since: 1924, kind: "temple", wgs: [126.672, 45.768], zone: "oldcity", focus: "oldcity", desc: "1924年建成于南岗大直街东端，集大雄宝殿、天王殿与八角七层砖塔于一体，为中国东北四大近代汉传佛教著名丛林之一。" },
    { id: "lm-unit731", name: "侵华日军第731部队遗址", since: 1936, kind: "memorial731", wgs: [126.632, 45.605], zone: "greater", focus: "greater", desc: "1936年日本关东军于平房设立细菌战秘密部队本部，遗留锅炉房残垣与“黑盒”罪证陈列馆，铭刻人类反战与和平警钟。" },
    { id: "lm-zhaolin", name: "兆麟公园（冰灯发源地）", since: 1946, kind: "zhaolin", wgs: [126.636, 45.775], zone: "oldcity", focus: "oldcity", desc: "原道里公园，1946年为纪念抗联名将李兆麟改今名；1963年在此举办新中国首届冰灯游园会，1985年首届国际冰雪节亦由此启幕。" },
    { id: "lm-heu", name: "哈尔滨工程大学（原哈军工大院）", since: 1953, kind: "heu", wgs: [126.678, 45.777], zone: "oldcity", focus: "oldcity", desc: "1953年9月创建“中国人民解放军军事工程学院”（哈军工），绿釉大屋顶建筑群大气端庄，孕育新中国国防船舶与军工学科群。" },
    { id: "lm-floodtower", name: "防洪胜利纪念塔", since: 1958, kind: "floodtower", wgs: [126.617, 45.777], zone: "oldcity", focus: "oldcity", desc: "1958年10月1日落成于中央大街北首斯大林公园，以22.5米主碑与二十根罗马柱廊铭记1957年哈尔滨军民战胜松花江特大洪水。" },
    { id: "lm-songhuabridge", name: "哈尔滨松花江公路大桥", since: 1986, kind: "highwaybridge", wgs: [126.586, 45.774], onWater: true, zone: "urban", focus: "urban", desc: "1986年8月30日建成通车的首座跨江公路大桥，荣获首届鲁班奖，开创松花江南北两岸全天候车马互通时代。" },
    { id: "lm-tigerpark", name: "东北虎林园", since: 1996, kind: "tigerpark", wgs: [126.665, 45.838], zone: "urban", focus: "urban", desc: "1996年借第三届亚冬会契机建于松花江北岸，占地144万平方米，为世界最大人工繁育与野化训练东北虎自然园林。" },
    { id: "lm-icesnow", name: "哈尔滨冰雪大世界", since: 1999, kind: "icesnow", wgs: [126.564, 45.788], zone: "urban", focus: "urban", desc: "1999年跨千年盛典创设的大型冰雪主题园区，取松花江原生大冰雕砌万丈琼楼；2022年立起120米雪花摩天轮，2025年闪耀亚冬会。" },
    { id: "lm-dragontower", name: "龙塔（黑龙江省广播电视塔）", since: 2000, kind: "dragontower", wgs: [126.682, 45.745], zone: "urban", focus: "urban", desc: "2000年投入使用的336米全钢结构多功能观光塔，耸立南岗开发区核心，为世纪之交亚洲前列高塔地标。" },
    { id: "lm-songbei", name: "松北区市政中心", since: 2004, kind: "civic", wgs: [126.545, 45.825], zone: "urban", focus: "urban", desc: "2004年设立松北区并启动‘北跃’战略，市政重心跨过松花江布局江北新区，引领哈尔滨走向一江居中新格局。" },
    { id: "lm-yangmingtan", name: "阳明滩大桥", since: 2011, kind: "suspensionbridge", wgs: [126.526, 45.774], onWater: true, zone: "urban", focus: "urban", desc: "2011年11月6日全线通车，以双塔自锚式悬索主跨凌空飞越西部松花江主航道与湿地滩涂，打通三环跨江大通道。" },
    { id: "lm-weststation", name: "哈尔滨西站（哈大高铁枢纽）", since: 2012, kind: "hsrstation", wgs: [126.576, 45.706], zone: "urban", focus: "urban", desc: "2012年12月1日随世界首条高寒高速铁路——哈大高铁同步启用，白色弧形巨穹重塑西南城门枢纽地位。" },
    { id: "lm-grandtheatre", name: "哈尔滨大剧院", since: 2015, kind: "grandtheatre", wgs: [126.612, 45.822], zone: "urban", focus: "urban", desc: "2015年落成松北文化中心岛，异型白色双曲面外壳如寒风吹塑的冰川雪丘蜿蜒伏于湿地之间，荣获全球年度建筑殊荣。" }
  ].map((lm) => ({ ...lm, pos: lonLatToAtlas(lm.wgs) }));

  // 60 Chronicle-Verified Events (1115 to 2025 across all 14 eras)
  const EVENTS = [
    // 金上京建都 (jin_capital: 1115 .. 1153)
    { id: "ev-1115", year: 1115, eraId: "jin_capital", landmarkId: "lm-shangjing", title: "完颜阿骨打于按出虎水立国称帝", category: "建国建都", summary: "1115年正月金太祖完颜阿骨打定国号大金、年号收国，定都会宁。", desc: "宋政和五年（金收国元年，1115年）正月，女真部首领完颜阿骨打在按出虎水（今阿什河）畔建国号“大金”，改元收国，以会宁为政治大本营，据《金史》开启崛起北亚、逐鹿中原的百廿年大金历史。", significance: "以今哈尔滨阿城“白城子”为核心的金源文化起点，亦为哈尔滨地域建都史最高峰。" },
    { id: "ev-1124", year: 1124, eraId: "jin_capital", landmarkId: "lm-shangjing", title: "天会二年营建上京皇城与南北双城", category: "都城规制", summary: "1124年金太宗下诏依中原规制营筑皇城宫殿与曲尺形外郭，周长达十一公里。", desc: "金太宗天会二年（1124年），随灭辽版图陡增，朝廷系统规划会宁府南北双城与中央内皇城（乾元殿、庆元宫等中轴宫殿群），引按出虎水充作城垣护城河与御苑渠水。", significance: "考古实测表明这种独特的“曲尺双城嵌套宫城”至今仍清晰留存于阿城遗址地表。" },
    { id: "ev-1138", year: 1138, eraId: "jin_capital", landmarkId: "lm-shangjing", title: "天眷元年正式定称“上京会宁府”", category: "礼制确立", summary: "1138年金熙宗置上京留守司并升会宁州为上京会宁府，行宋辽汉式官制。", desc: "金熙宗天眷元年（1138年），朝廷改定官制、颁行天眷新制，正式命都会宁为“上京会宁府”并置上京留守司，广召各地工匠与名儒入京讲学刊书。", significance: "标志女真政权完成了由部落联盟向中原体系多民族王朝大都城的制度飞跃。" },
    { id: "ev-1153", year: 1153, eraId: "jin_capital", landmarkId: "lm-shangjing", title: "海陵王贞元元年迁都中都，夷毁故宫", category: "迁都沧桑", summary: "1153年完颜亮迁都燕京（金中都），削“上京”号并一度平毁会宁宫阙。", desc: "金海陵王贞元元年（1153年）三月，完颜亮为推行南下战略迁都燕京改号中都；随后于正隆二年（1157年）派员尽毁会宁府宗庙宫殿，夷平旧址耕种。", significance: "金上京结束了三十八年帝国首都岁月，但女真故土的金源文脉并未断绝。" },
    // 金源故京 (jin_restored: 1154 .. 1234)
    { id: "ev-1173", year: 1173, eraId: "jin_restored", landmarkId: "lm-shangjing", title: "金世宗大定十三年复立“上京”名号", category: "故都重光", summary: "1173年金世宗念念不忘金源祖业，下诏复称会宁府为上京并修太祖庙。", desc: "金世宗大定十三年（1173年），素以“小尧舜”著称的完颜雍拨乱反正，下诏恢复会宁府“上京”尊号并修葺阿骨打陵寝与宗庙，遣重臣留守以护东北根基。", significance: "彰显金中叶保存女真语歌、故土仪礼与北疆稳固的重心布局。" },
    { id: "ev-1184", year: 1184, eraId: "jin_restored", landmarkId: "lm-shangjing", title: "大定二十四年世宗东巡故都宴宗室", category: "巡幸盛典", summary: "1184年金世宗亲自回銮会宁驻跸逾年，拜祭太祖睿陵与宗亲欢宴女真故歌。", desc: "金大定二十四年（1184年）春，金世宗自中都启銮东归上京会宁府驻留逾年（至次年四月），自弹女真曲、诫宗室勿忘祖宗弓马勤俭之风，留下一段民族史美谈。", significance: "上京白城迎来晚金时期最后一次盛世东归巡幸高光。" },
    { id: "ev-1215", year: 1215, eraId: "jin_restored", landmarkId: "lm-shangjing", title: "贞祐战乱与蒲鲜万奴起兵东北", category: "鼎革烽烟", summary: "1215年前后东真蒲鲜万奴起兵攻取上京路，会宁城历经战火而渐荒。", desc: "金宣宗南迁汴京之际，辽东宣抚使蒲鲜万奴于1215年自立天王（后号东夏）挥师北上占领上京会宁府一带；随后蒙古铁骑席卷松阿什河盆地，会宁城防逐步沉寂于草原荒野。", significance: "自此“上京白城”渐成凭吊金源兴衰的黄土废墟，供后世史家摩挲。" },
    // 元明边驿 (yuan_ming: 1235 .. 1643)
    { id: "ev-1287", year: 1287, eraId: "yuan_ming", landmarkId: "lm-shangjing", title: "至元二十四年置开元路镇抚松花江东", category: "行省驿传", summary: "1287年元世祖平定乃颜之乱于松花江畔，辽阳行省设开元路及“站赤”。", desc: "元至元二十四年（1287年），元世祖忽必烈亲征平定东道诸王乃颜叛乱并亲临松花江沿岸督战；次年稳定辽阳行省开元路建置，沿阿什河至松花江北岸设海青站、狗站（冰川狗爬犁雪驿）。", significance: "北方冰上“狗站”雪道开启了近七百年前哈尔滨地域依托冰河交通的时代注脚。" },
    { id: "ev-1409", year: 1409, eraId: "yuan_ming", landmarkId: "lm-shangjing", title: "永乐七年置奴儿干都司与卫所水驿", category: "北疆统辖", summary: "1409年明廷设奴儿干都司，今阿城及松花江南岸属亦失哈往来水驿卫所网。", desc: "明永乐七年（1409年），明成祖设奴儿干都司统辖黑龙江流域诸女真卫所（含阿剌山卫等），钦差太监亦失哈数次造大船顺松花江北下巡抚，将沿江“晒网场”（哈鲁滨音源之一）串联入大明驿传体系。", significance: "明代水陆驿传记录留存了早期松花江渔猎与商旅聚落“哈尔滨”名字的最早渊源。" },
    // 清初驻防 (early_qing: 1644 .. 1795)
    { id: "ev-1726", year: 1726, eraId: "early_qing", landmarkId: "lm-alchuka", title: "雍正四年设阿勒楚喀协领筑营城", category: "八旗驻防", summary: "1726年清廷在阿什河北畔设阿勒楚喀协领，借金故城砖石营筑八旗防营。", desc: "清雍正四年（1726年）正式拨八旗官兵四百名驻防阿什河北（满语“阿勒楚喀”，即“按出虎”转音，金之意），并取材金上京白城遗址残砖筑起阿勒楚喀要塞城垣，逐步形成近代阿城镇中心。", significance: "结束金末以来的四百年荒旷，阿勒楚喀重回黑龙江中南部行政驻防前沿。" },
    { id: "ev-1734", year: 1734, eraId: "early_qing", landmarkId: "lm-hulan", title: "雍正十二年建呼兰城，筑垣设城守尉", category: "江北肇基", summary: "1734年清政府设呼兰城守尉并建土城垣与官仓，江北地区初成重要城郭。", desc: "清雍正十二年（1734年），清廷于松花江北岸呼兰河口上游筑“呼兰城”（周长九里半）置城守尉，设八旗官庄开垦良田，并与南岸阿勒楚喀互为松花江南北官渡犄角。", significance: "呼兰古城是近代哈尔滨行政区建立之前松花江中心江段最早成规模的城市聚落。" },
    { id: "ev-1744", year: 1744, eraId: "early_qing", landmarkId: "lm-alchuka", title: "乾隆九年设拉林副都统移驻京旗屯垦", category: "京旗开垦", summary: "1744年清廷设拉林副都统统辖拉林、阿勒楚喀，并分批移北京闲散八旗赴此屯居。", desc: "清乾隆九年（1744年），为缓解京师八旗生计并充实东北边疆，朝廷设立拉林副都统衙门，大批京旗官兵举家落户拉林、阿勒楚喀肥沃平原兴农建屯，使哈尔滨东南与西南乡村广设“旗屯”。", significance: "“京旗屯田”带来精致中原满汉农业生活俗习，丰富了本地地名学层。" },
    { id: "ev-1756", year: 1756, eraId: "early_qing", landmarkId: "lm-alchuka", title: "乾隆二十一年升设阿勒楚喀副都统", category: "重镇定格", summary: "1756年自拉林分置阿勒楚喀副都统衙门，统筹松花江以南广阔军政。", desc: "清乾隆二十一年（1756年）朝廷改分辖区，专置正二品“阿勒楚喀副都统”驻扎阿勒楚喀城，其管辖范围向北延伸及今哈尔滨江岸及松花江上游广袤大地，延至清末裁旗改民。", significance: "阿勒楚喀副都统辖地构成了今天大哈尔滨南半部版图的清代正统前身。" },
    // 开禁前夜 (late_qing_pre: 1796 .. 1897)
    { id: "ev-1815", year: 1815, eraId: "late_qing_pre", landmarkId: "lm-shuangcheng", title: "嘉庆二十年开屯设治双城堡", category: "西南农垦", summary: "1815年设双城堡协领迎京旗开荒并建堡垣，“北满粮仓”西南大镇崛起。", desc: "清嘉庆二十年（1815年），清廷在松花江南肥沃黑土地开辟双城堡（今哈尔滨市双城区）设置协领建堡垒、划定三千户旗屯井田，日后发展为光绪年间双城厅繁盛商埠。", significance: "双城与呼兰、阿城宛如三足鼎立于松花江畔平原之上，环拱哈尔滨核心江段。" },
    { id: "ev-1862", year: 1862, eraId: "late_qing_pre", landmarkId: "lm-hulan", title: "同治元年设呼兰厅并开禁招垦", category: "闯关东潮", summary: "1862年放开黑龙江南部柳条边禁设呼兰厅，鲁冀豫流民乘渡船“闯关东”大举北上。", desc: "清同治元年（1862年）设置直隶抚民厅“呼兰厅”管理汉民农耕税赋；“开禁放荒”彻底点燃关内“闯关东”大迁徙浪潮，渡口南岸田家烧锅、傅家店与渔村烟火日益集聚成埠。", significance: "海量关内移民劳动力的涌入，为三十余年后现代哈尔滨爆炸式扩张备好了人文土壤。" },
    { id: "ev-1896", year: 1896, eraId: "late_qing_pre", landmarkId: "lm-xiangfang", title: "光绪二十二年《中俄密约》签署，铁路勘线临江", category: "大变前夕", summary: "1896年签约准修东清（中东）铁路；沙俄勘线员看中香坊与松花江正中交叉点。", desc: "光绪二十二年（1896年），清俄签订《中俄御敌互相援助条约》（中俄密约）及修路合同。俄国工程师几经踏勘，选定地势稳固、避开漫滩的香坊及松花江南岸台地作为连接东西干线与南满支线的总中枢。", significance: "千载农牧渔村瞬间站在了欧亚大动脉与远东地缘历史风暴的十字路口。" },
    // 中东铁路 (cer_birth: 1898 .. 1904)
    { id: "ev-1898", year: 1898, eraId: "cer_birth", landmarkId: "lm-xiangfang", title: "沙俄工队登岸香坊“田家烧锅”，建城元年", category: "建城肇始", summary: "1898年春筑路队进驻香坊“老哈尔滨”设工程总局，通常视作现代哈尔滨开埠建城之始。", desc: "1898年4–6月（光绪二十四年），中东铁路工程局先遣队乘轮船抵松花江南岸后，向东南八里处的清末大型油坊作坊“田家烧锅”（原香坊中心，被称作“老哈尔滨”）进驻，建起工棚、俄式教堂与铁厂，全线筑路由此发令。", significance: "公认的现代哈尔滨建城元年，城市空间由此循铁路线次第向西北江岸生长。" },
    { id: "ev-1898b", year: 1898, eraId: "cer_birth", landmarkId: "lm-zhongyang", title: "开辟道里埠头区并初修“中国大街”", category: "商埠兴起", summary: "1898年沿江低滩辟作建材卸载与航运码头（埠头区），修土石路名“中国大街”。", desc: "伴随松花江水运抢运钢轨水泥，紧靠南岸码头的道里“埠头区”（Pristan）顺江铺开；沿纵向一条车辙满布的泥泞通道起名“中国大街”（Kitaiskaya Street），大批华工商店与俄侨工坊沿道扎堆。", significance: "后来的世界级步行名街“中央大街”正是诞生于这一百余年前的建材运输车马土道。" },
    { id: "ev-1899", year: 1899, eraId: "cer_birth", landmarkId: "lm-harbinstation", title: "规划“新哈尔滨”（南岗）并建松花江站", category: "城市规划", summary: "1899年在秦家岗高坡台地设中东铁路行政总枢（新市），动建松花江火车站。", desc: "1899年沙俄规划师避开江畔涝洼，选址高出江面十余米、形状宛如伏龙的秦家岗（今南岗大直街一带）建设“新哈尔滨”（Novy Gorod），在西部岭巅立“松花江站”（哈尔滨站前身）辐射网状放射大道。", significance: "精妙顺应地形地貌的城市“高岗行政—滨江商贸—老坊手工业”多组团城市雏形诞生。" },
    { id: "ev-1900", year: 1900, eraId: "cer_birth", landmarkId: "lm-nicholas", title: "全木构圣尼古拉教堂落成秦家岗中心广场", category: "地标首立", summary: "1900年12月俗称“喇嘛台”的俄罗斯全木结构八角形大教堂落成“龙脊”最高点。", desc: "1899年奠基、1900年12月竣工于秦家岗大直街十字正中广场的圣尼古拉教堂，全堂未用铁钉纯依俄国“井干式”木架构筑高耸八角帐篷尖顶，成为当时全哈尔滨视野最开阔的地标象征。", significance: "以它为放射原点展开的道路放射网格，定义了南岗老城区长达百余年的空间对称轴线。" },
    { id: "ev-1901", year: 1901, eraId: "cer_birth", landmarkId: "lm-binzhoubridge", title: "第一座跨松花江铁桥（滨洲铁路桥）竣工", category: "一桥南北", summary: "1901年10月1015米十九孔松花江钢桁铁路大桥落成通车，贯通漫长欧亚大陆铁道。", desc: "历经冰冻洪水严苛挑战后，中东铁路松花江第一大桥（后称滨洲线铁路桥）于1901年10月竣工通车，八孔钢桁主跨凌波横架道里与江北，使重型蒸汽机车从此长驱跨越松花江天堑。", significance: "打破千万年来依靠夏季渡船与冬季走冰道过江的限制，重塑黑龙江南北通衢。" },
    { id: "ev-1903", year: 1903, eraId: "cer_birth", landmarkId: "lm-harbinstation", title: "中东铁路全线通车，哈尔滨成远东大都会", category: "铁道枢纽", summary: "1903年7月14日中东铁路东西线及旅大南满线全线营业，哈尔滨跃升欧亚都会。", desc: "1903年7月14日西起满洲里、东出绥芬河经哈尔滨折向南方的“丁”字形铁路全面通车，列车直通莫斯科与海参崴；日后欧美亚三十余国侨民陆续汇聚、十六国设领事馆，“东方莫斯科”气象由此大成。", significance: "标志一座从零起建的现代化铁路国际化大都会正式屹立中国东北版图。" },
    // 开埠抗疫 (port_plague: 1905 .. 1919)
    { id: "ev-1905", year: 1905, eraId: "port_plague", landmarkId: "lm-daowai", title: "清政府设立“滨江厅”，华商市政驻足傅家甸", category: "主权自理", summary: "1905年末清廷顺应傅家甸（老道外）人口激增设滨江厅，脱离俄人行政辖界自主治理。", desc: "在沙俄以铁路附属地夺管城市主权的夹缝中，紧邻铁路东侧不在附属地内的华工渔村傅家店（迅速发展成“傅家甸”）迎来剧增华商。光绪三十一年末（1905–1906年）清廷奏准设“滨江厅”及哈尔滨关道（首任道台杜学瀛、继任施肇基），坚决维护江航主权与华人自治。", significance: "确立哈尔滨百年“华商老道外（道外）”与“铁路附属地（道里南岗）”双元共荣空间密码。" },
    { id: "ev-1907", year: 1907, eraId: "port_plague", landmarkId: "lm-sophia", title: "哈尔滨正式开埠通商，始建木构圣索菲亚教堂", category: "国际商埠", summary: "1907年开埠设滨江海关吸引世界商行；同年沙俄东西伯利亚步兵师筑随军索菲亚木教堂。", desc: "1907年1月清廷宣布哈尔滨正式为国际通商口岸（开埠）并设滨江关，外资银行洋行（秋林、汇丰、横滨正金等）密集进驻；同年三百米外透笼街建成第一座木结构圣索菲亚随军教堂（即今日名构前身）。", significance: "开埠赋予哈尔滨“国际商埠”合法身份，开启中西商贸碰撞最绚烂的时代。" },
    { id: "ev-1909", year: 1909, eraId: "port_plague", landmarkId: "lm-harbinstation", title: "安重根在哈尔滨站月台击毙伊藤博文", category: "风云际会", summary: "1909年10月26日朝鲜义士安重根在哈尔滨车站击毙日本元老伊藤博文，震动远东。", desc: "1909年10月26日清晨，日本首任朝鲜统监、枢密院议长伊藤博文专列驶抵哈尔滨站检阅仪仗；隐伏月台的义士安重根果断连发数枪击毙侵略元凶。今天哈尔滨站一隅仍保留当年见证与安重根义士纪念馆。", significance: "一座火车站台浓缩了二十世纪初东北亚殖民争夺与东亚人民民族反抗的历史交锋。" },
    { id: "ev-1910", year: 1910, eraId: "port_plague", landmarkId: "lm-daowai", title: "伍连德临危受命率队扑灭东北大鼠疫", category: "医学丰碑", summary: "1910年12月肺鼠疫席卷傅家甸；伍连德创“伍氏口罩”、断交通并首行焚尸彻底控疫。", desc: "1910年末致命肺鼠疫自中东铁路涌向哈尔滨傅家甸。三十一岁的剑桥博士伍连德奉清廷之命抵哈，打破“非鼠蚤传播”偏见锁定人际飞沫途径，发明双层纱布“伍氏口罩”，对傅家甸实施科学分区分格封控并力主火化病亡遗体，仅四个月大获全胜！", significance: "1911年4月中国首次在奉天举办“万国鼠疫研究会”；伍连德自哈尔滨写就中国现代公共卫生开篇传奇。" },
    { id: "ev-1911", year: 1911, eraId: "port_plague", landmarkId: "lm-hulan", title: "民国女作家萧红诞于呼兰城，情牵松呼两岸", category: "文坛明珠", summary: "1911年萧红生于呼兰城，此后求学哈尔滨东省特别区女中并投身北国抗战文学创作。", desc: "1911年端午节，张乃莹（笔名萧红）诞生于哈尔滨北呼兰县龙王庙路（今呼兰萧红故居）。1927年起赴哈尔滨读中学、与萧军办《国际协报》副刊并经历1932洪水困顿，日后凭回忆名作《呼兰河传》《生死场》奠定“民国四大才女”文学地位。", significance: "让呼兰小城与松花江风霜成为中国现代文学版图上最深邃抒情的黑土地符号。" },
    { id: "ev-1914", year: 1914, eraId: "port_plague", landmarkId: "lm-daowai", title: "“中华巴洛克”商街建筑在老道外蓬勃成片", category: "建筑奇葩", summary: "1910年代中后期华商纷纷在老道外靖宇街兴起“外巴洛克内四合院”，尽展民族商魂。", desc: "清末民初大量闯关东工商业主发迹傅家甸（1913改滨江县），为比肩俄占道里西洋美感又守住中国院落家族生活伦理，大胆令中国传统瓦匠把巴洛克卷草浮雕置换成蝙蝠、葡萄、牡丹与老字号匾额，“前店后宅”形成四通八达的“中华巴洛克”。", significance: "中国近现代建筑史上唯一由本土民营市井工匠自发创造出中西合璧的建筑大奇迹。" },
    // 万国建筑 (orient_paris: 1920 .. 1931)
    { id: "ev-1920", year: 1920, eraId: "orient_paris", landmarkId: "lm-hit", title: "创办“哈尔滨中俄工业学校”（哈工大肇始）", category: "高教奠基", summary: "1920年10月设铁道与电气科（首招103人），1928年定名哈尔滨工业大学。", desc: "为应对中东铁路高阶技术人才断层并吸收侨俄高校师资，1920年10月17日哈尔滨中俄工业学校在公司街校舍正式开学（后于1922升大学、1928年归中华民国东省特别区刘哲首任中国校长并正式定名“哈尔滨工业大学”，张学良任理事长）。", significance: "开创东北亚一所极高起点、双语严格治校并日后领跑中国航天国防的重工高等学府。" },
    { id: "ev-1923", year: 1923, eraId: "orient_paris", landmarkId: "lm-sophia", title: "砖石重构圣索菲亚教堂，“东方小巴黎”天际成形", category: "建筑瑰宝", summary: "1923年9月奠基按克里亚西科夫图纸扩建现存巨型红砖拜占庭教堂，高逾53米。", desc: "因木教堂不敷东正教盛况，1923年9月正式奠基按建筑师科·克里亚西科夫方案全砖结构重建圣索菲亚教堂（1932年11月全部落成）。高53.35米的墨绿色拉长鼓座大洋葱穹顶配对称帐篷钟楼，与当时万余白俄流亡艺术家共同把哈尔滨推向音乐建筑艺术之巅。", significance: "这座建筑本身（今哈尔滨建筑艺术馆）成为了全球辨识“哈尔滨”的第一视觉图腾。" },
    { id: "ev-1924", year: 1924, eraId: "orient_paris", landmarkId: "lm-jile", title: "极乐寺落成南岗大直街东端，法音庄严北疆", category: "佛教名刹", summary: "1924年名僧倓虚法师主持建成极乐寺，立起七级八角浮屠与四大近代汉传大丛林之一。", desc: "随着华人地位上升，民族企业家集资于1923–1924年间于南岗大直街东端兴筑净土道场“极乐寺”，青砖飞檐大雄宝殿与七层八角砖石浮屠塔与西边林立东正教、天主教堂形成东西宗教文化奇观。", significance: "展现了开放包容时期近代大都市中西文明并蓄而各美其美的文化张力。" },
    { id: "ev-1925", year: 1925, eraId: "orient_paris", landmarkId: "lm-zhongyang", title: "铺筑面包石、正名“中央大街”，七十余名楼比邻", category: "商业中心", summary: "1924年全线铺设花岗岩方块石（面包石），1925年正式易名为“中央大街”。", desc: "为治理雨涝泥泞，1924年5月市政拨巨款请俄籍工程师监工、耗时百余日沿全长1450米路面精密嵌铺八十七万块高密度坚硬花岗岩方块石（形似俄式小面包），1925年5月正名为“中央大街”；马迭尔宾馆、松浦洋行等文艺复兴/折衷主义名楼依次列阵。", significance: "一百年后游人踩在脚下仍温润发亮的方石长街，成了全中国第一条步行城市长廊名片。" },
    { id: "ev-1926", year: 1926, eraId: "orient_paris", landmarkId: "lm-zhongyang", title: "废止俄人自治会，设东省特别区“哈尔滨特别市”", category: "收回主权", summary: "1926年3月中国政府正式收回道里南岗市政权设哈尔滨特别市，结束俄管自治。", desc: "1924年中苏协定及随后东北当局举措下，1926年3月30日东省特别区行政长官张焕相正式强硬接管并撤销白俄控制的“哈尔滨自治公议会”，改立中国政府主导的“哈尔滨特别市政局”，一雪二十八年侨民租界式特权之耻。", significance: "哈尔滨终于迎来中国政府全面行使其市政治权与市政现代化建设的新起点。" },
    // 抗争铭记 (occupation: 1932 .. 1945)
    { id: "ev-1932", year: 1932, eraId: "occupation", landmarkId: "lm-harbinstation", title: "哈尔滨保卫战与伪“哈尔滨特别市”沦陷", category: "血火抗战", summary: "1932年1–2月爱国将领丁超、李杜、冯占海率部浴血抗击日军；2月5日城市陷落。", desc: "“九一八”后吉林自卫军李杜、丁超等爱国将领坚守哈尔滨外围（双城、阿城及双城堡方向）抗击日伪精锐。寡不敌众后1932年2月5日日军侵入市区；同年夏松花江百年一遇特大洪水倒灌老城，1933年日伪强并两岸四城为“伪哈尔滨特别市”。", significance: "铭刻了关东大地上中华军民前赴后继抵抗法西斯入侵的悲壮初章。" },
    { id: "ev-1936", year: 1936, eraId: "occupation", landmarkId: "lm-unit731", title: "日本关东军731部队在平房设立细菌战秘密本部", category: "铁证警示", summary: "1936年侵华日军将石井四郎731细菌战基地迁建南郊平房镇，行毁灭人性活体实验。", desc: "1936年起侵华日军在哈尔滨南郊平房镇圈地六平方公里修建全封闭“四方楼”及特设监狱，对中苏朝等抗日志士和平民施以酷烈冻伤、细菌散播与人体实验。1945年败退时仓促炸毁四方楼，遗存锅炉房残址铁证如山。", significance: "今日的“黑盒”罪证陈列馆以冷峻废墟告诫人类：永远勿忘国耻、誓死守卫和平。" },
    { id: "ev-1945", year: 1945, eraId: "occupation", landmarkId: "lm-harbinstation", title: "抗战胜利光复，十四年黑暗沦陷宣告终结", category: "黎明光复", summary: "1945年8月随着反法西斯战争胜利，日军交出控制权，哈尔滨百姓重获新生。", desc: "1945年8月中旬苏军进驻哈尔滨并摧毁伪满殖民统治机构，长达十四年的伪满军警压迫彻底土崩瓦解。街头重挂中国国旗，东北烈士纪念馆（一曼街）筹起，抗战英烈杨靖宇、赵尚志、赵一曼之英名回荡江城。", significance: "哈尔滨迈过历史最暗黑长夜，迅速迎向新中国的东方晨曦。" },
    // 共和国长子 (liberation: 1946 .. 1956)
    { id: "ev-1946", year: 1946, eraId: "liberation", landmarkId: "lm-zhaolin", title: "1946年4月28日哈尔滨解放，全中国最早解放的大城市", category: "率先解放", summary: "1946年4月28日东北民主联军解放哈尔滨；同岁葬李兆麟将军并改公园名“兆麟”。", desc: "1946年4月28日东北民主联军进驻接管哈尔滨全城（成为全中国最早获得彻底解放的百万人口级重要大都市），从此成为解放战争东北后方核心中枢与人民政权城市建设试验田；同年为纪念遭国民党特务暗杀的李兆麟将军，将原道里公园命名为“兆麟公园”。", significance: "赢得“共和国长子与人民城市先锋”的光荣历史称谓，1948年第六次全国劳大亦在此召开。" },
    { id: "ev-1950", year: 1950, eraId: "liberation", landmarkId: "lm-hit", title: "哈工大移交中国政府，铸“工程师的摇篮”", category: "工业育才", summary: "1950年哈尔滨工业大学正式回归新中国中央政府，为重工业全国输送核心人才。", desc: "1950年随着中苏协定履行，哈尔滨工业大学移交中央人民政府工业部管辖，面向全国延揽尖端师生与大批苏联工程专家，创造性构建“规格严格、功夫到家”校训学风。", significance: "在“一五”期间成批次向全国输出千名高校“八百壮士”师资与技术专家。" },
    { id: "ev-1953", year: 1953, eraId: "liberation", landmarkId: "lm-heu", title: "陈赓大将创立中国人民解放军军事工程学院（哈军工）", category: "国防基石", summary: "1953年9月于南岗文庙东侧建校开训，绿色琉璃大屋顶建筑群铸造中国军工魂。", desc: "1953年9月1日陈赓担任首任院长兼政委，率全军在南岗东大直街建造气宇轩昂的中国古典大屋顶军工校舍（31号楼、41号楼、21号楼等今尚屹立如初），设空、炮、海、装、工五系开启现代军工科教。", significance: "孕育了如今哈尔滨工程大学、国防科大等多所国家顶尖军工脊梁名校。" },
    { id: "ev-1954", year: 1954, eraId: "liberation", landmarkId: "lm-xiangfang", title: "黑龙江定省会哈尔滨，“三大动力”点亮新中国", category: "省治重工", summary: "1954年8月原松江省与黑龙江省合并定省会于哈尔滨；“一五”苏联援建项目集群崛起。", desc: "1954年8月松江省与黑龙江省合并（原松江省治本即哈尔滨，原黑龙江省治齐齐哈尔），正式确立哈尔滨作为大黑龙江省省会迄今之崇高地位；同期“三大动力”（哈电、哈汽、哈锅）、东北轻合金（101厂）、哈量等大批国之重器扎根香坊与平房。", significance: "使哈尔滨不仅拥有省会正席地位，更以自主制造第一批大型水轮发电机挺起共和国重工脊梁。" },
    // 抗洪冰灯 (flood_ice: 1957 .. 1977)
    { id: "ev-1957", year: 1957, eraId: "flood_ice", landmarkId: "lm-zhongyang", title: "二十万军民昼夜鏖战四十八天，击退百年特大洪峰", category: "抗洪精神", summary: "1957年9月松花江出现超1932年百年特大洪水，全城严防死守保江堤无恙。", desc: "1957年夏秋松花江暴发百年未遇洪峰（水位高达120.30米，悬于高出老城城区数米之上！）。全城二十余万市民工人学生背沙扛袋沿着斯大林公园及中央大街江堤昼夜鏖战四十余昼夜，最终固若金汤保护全城安然无恙。", significance: "铸就了无坚不摧的城市群防英雄史诗与高标准江堤防洪体例。" },
    { id: "ev-1958", year: 1958, eraId: "flood_ice", landmarkId: "lm-floodtower", title: "防洪胜利纪念塔落成中央大街北首江畔", category: "城市图腾", summary: "1958年10月1日高22.5米防洪纪念塔落成斯大林公园，以水池定格洪峰刻度。", desc: "由中苏建筑师巴吉斯与哈工大李光耀设计合璧，1958年国庆节建成的防洪纪念塔耸立斯大林公园正中央：古罗马科林斯列柱半圆环抱花岗岩塔座，塔基下方特意造起双层水池精确标刻1932年与1957年最高危急水位。", significance: "超越一切欧式昔日印记，升华为新中国冰城人民自己用双手雕塑起的第一城市精神坐标。" },
    { id: "ev-1963", year: 1963, eraId: "flood_ice", landmarkId: "lm-zhaolin", title: "首届哈尔滨冰灯游园会亮灯，中国现代冰雕开先河", category: "冰灯诞生", summary: "1963年2月哈尔滨市政府于兆麟公园办首届冰灯游园会，“喂得罗”冻冰桶绽异彩。", desc: "从清末江渔灯火演变，1963年元宵前后市里依托传统“喂得罗”铁桶、大锯切割江冰配以彩色电灯在兆麟公园举办全中国首次大规模主题“冰灯游园会”，晶莹剔透震动大江南北，并引发人民日报专题点赞。", significance: "使寒冷漫长冬夜彻底转化为令国人神往的神奇艺术奇观，“冰城”之美扬名海内。" },
    { id: "ev-1966", year: 1966, eraId: "flood_ice", landmarkId: "lm-nicholas", title: "圣尼古拉教堂（喇嘛台）在十年动乱中被毁", category: "遗产沧桑", summary: "1966年8月建成六十六年的木结构圣尼古拉大教堂被拆毁，原址后辟红博广场。", desc: "1966年8月23日夜至次日清晨，“破四旧”浪潮令工人不得不出动钢缆卷扬机拉拽方才拆除坚固的圣尼古拉全木构八角殿堂（后大钟运往五大连池，2002年追回展陈）；原址空旷大广场日后定名红博广场，成为老市民对消逝风物的深深遗憾。", significance: "也反面唤醒了七八十年代末哈尔滨全城保护中央大街、圣索菲亚与巴洛克建筑遗产的自觉使命。" },
    // 冰雪初兴 (reform_ice: 1978 .. 1999)
    { id: "ev-1983", year: 1983, eraId: "reform_ice", landmarkId: "lm-alchuka", title: "呼兰、阿城并入哈尔滨市（1996全并松花江地区）", category: "版图扩容", summary: "1983年10月呼兰、阿城两古邑划归哈尔滨；1996年撤销松花江地区全域入哈。", desc: "顺应城乡一体趋势，1983年10月首先将千年历史根脉所在的呼兰县与金源故城所在的阿城县划回哈尔滨市直辖，1996年再次并入双城五常尚志宾县等原松花江地区全境，辖区跃达五万三千余平方公里。", significance: "实现了金源古都故土与近代铁路大都市千年历史版图在行政空间上的盛大团圆。" },
    { id: "ev-1985", year: 1985, eraId: "reform_ice", landmarkId: "lm-zhaolin", title: "1985年1月5日首届“哈尔滨冰雪节”盛大启幕", category: "节庆扬名", summary: "1985年首届哈尔滨冰雪节在兆麟公园揭幕，开创中国首个国际级地方冰雪盛会。", desc: "1985年1月5日正值一年中最寒隆冬时节，首届哈尔滨冰雪节正式开幕（现与日本札幌、加拿大魁北克、挪威奥斯陆并举世界四大国际冰雪节）。从此百万市民每年与雪雕冬泳共欢舞。", significance: "彻底把“冰天雪地”化作文旅经济破局、面向全球开放交流的金色城市请柬。" },
    { id: "ev-1986", year: 1986, eraId: "reform_ice", landmarkId: "lm-songhuabridge", title: "哈尔滨松花江公路大桥竣工通车", category: "公路飞虹", summary: "1986年8月30日首座现代化公路大桥落成剪刀引桥跨江，斩获首届全国鲁班奖。", desc: "1983年动工、1986年8月30日全线通车的哈尔滨松花江公路大桥（斜坡接往河图街及江北公路），彻底改写了自1901年以来八十余年汽车必须依靠轮渡或冬天走冰道过松花江的历史。", significance: "大桥通车为江北太阳岛开放及后来松北跨江新区开辟了第一条汽车大通途。" },
    { id: "ev-1996", year: 1996, eraId: "reform_ice", landmarkId: "lm-tigerpark", title: "承办第三届亚冬会、建东北虎林园，步行街与教堂重光", category: "城颜焕新", summary: "1996年亚冬会召开之际开通虎林园；次年设中央大街中国首条步行街、敞开索菲亚广场。", desc: "1996年2月哈尔滨首次高标准迎办第三届亚洲冬季运动会；同年江北建成东北虎林园（保护濒危东北虎），并将圣索菲亚教堂列入全国重点文物保护单位（1997拆迁周边棚户腾出广袤索菲亚广场并立中央大街全步行街区）。", significance: "1996—1997年的大焕新彻底奠定当代中外游客熟知的古典建筑广场绝美观瞻景观。" },
    { id: "ev-1997", year: 1997, eraId: "reform_ice", landmarkId: "lm-shangjing", title: "阿城金上京历史博物馆新馆落成开放", category: "古迹新生", summary: "1997年金上京博物馆新馆迁建会宁遗址旁，与皇城墙垣及太祖陵组成金源文化园。", desc: "在始建于1961年的阿城县博物馆基础上，1997年金上京历史博物馆全新仿古展馆迁建于白城古城垣西缘与太祖陵北侧，铜坐龙、女真大字碑与金源玉器在此熠熠生辉。", significance: "把昔日散落的松阿什河考古重宝系统梳理呈现，让哈尔滨城市编年溯源整整跨越九百年。" },
    { id: "ev-1999", year: 1999, eraId: "reform_ice", landmarkId: "lm-icesnow", title: "世纪跨年“哈尔滨冰雪大世界”横空出世", category: "冰雪奇观", summary: "1999年12月迎千禧庆典于江北辟20万平米巨园采冰六万方，筑成奇幻冰雪城堡。", desc: "为迎接2000年神州世纪游千禧盛典，哈尔滨于1999年末组织五千名冰雪工匠自冰封松花江采割天然透亮大冰六万立方米，首次于太阳岛周边打造大型实景体量冰建筑乐园“哈尔滨冰雪大世界”。", significance: "将冰灯“微景”推向百丈“巨构城堡”的新纪元，成世界体量最大冰雪主题公园。" },
    // 松北跨江 (songbei_era: 2000 .. 2015)
    { id: "ev-2000", year: 2000, eraId: "songbei_era", landmarkId: "lm-dragontower", title: "336米黑龙江省广播电视塔“龙塔”点亮天际", category: "世纪高标", summary: "2000年10月高度336米的钢结构“龙塔”启用，集广电发射、观光科普于一身。", desc: "这座外貌俊朗挺拔的336米全钢桁架建筑于2000年投入使用（当时居亚洲同类全钢塔之冠），高空悬挑透明玻璃云中漫步圈令人可俯瞰全城十字江川，成为21世纪初期哈尔滨的当代视觉新中心。", significance: "印证千禧之际南岗会展与城市现代服务片区的迅速崛起。" },
    { id: "ev-2004", year: 2004, eraId: "songbei_era", landmarkId: "lm-songbei", title: "设立松北区，“一江居中、南北互动”战略全面落子", category: "跨江北跃", summary: "2004年析设松北区（后续市行政中心迁驻），城市从“南岸单核”迈向双岸共生。", desc: "2004年国务院批准调整哈尔滨区划正式成立松北区；紧随哈尔滨“北跃南拓”规划，市政府办公驻地、科创总部及金融中心相继跨过松花江布阵太阳岛以北广阔平原。", significance: "松花江由往日城区最北部边界正式化为串联江南历史老城与江北现代化新城的璀璨内河轴心。" },
    { id: "ev-2011", year: 2011, eraId: "songbei_era", landmarkId: "lm-yangmingtan", title: "阳明滩大桥双塔凌波跨江，三环大通道合龙", category: "交通跨越", summary: "2011年11月阳明滩大桥通车，飞越松花江西部阳明滩岛并对接群力音乐湿地。", desc: "伴随群力外滩新生及松北西部崛起，2011年全长逾十五公里的阳明滩大桥（八车道双塔自锚式悬索结构）架通松花江上，连同2010年通车的松浦大桥共同改写老城跨江拥堵格局。", significance: "促成群力音乐长廊、金河湾与松北科技创新新区三十分钟立体融合圈。" },
    { id: "ev-2012", year: 2012, eraId: "songbei_era", landmarkId: "lm-weststation", title: "哈大高铁全线贯通，高寒巨枢哈尔滨西站启幕", category: "高铁时代", summary: "2012年12月1日世界首条高寒高速铁路正式通车，哈尔滨西站开门迎高铁动车。", desc: "克服零下四十度极端冻土技术难题，哈大客运专线（京哈高铁东北核心段）与大气舒展的哈尔滨西站于2012年12月1日同步开通运营，四小时内高速通抵长春沈阳大连渤海湾。", significance: "让中国最北端特大省会从此步入全天候四通八达的高寒高速铁路新时代。" },
    { id: "ev-2013", year: 2013, eraId: "songbei_era", landmarkId: "lm-hit", title: "中国首条耐高寒地铁——哈尔滨地铁1号线通车", category: "立体地下", summary: "2013年9月26日地铁1号线贯通“龙脊”大直街地下，防寒列车贯穿城市东西。", desc: "经历极端抗冻严寒考验，沿大直街铺筑在原中东铁路与百年建筑群地下的哈尔滨地铁1号线（哈东站—哈南站）于2013年9月正式投入运营，连通哈工程、哈工大与核心商圈。", significance: "日后更叠加2号线（2021穿过松花江底连起冰雪大世界、索菲亚教堂及火车站）形成雪国地下铁路网。" },
    { id: "ev-2015", year: 2015, eraId: "songbei_era", landmarkId: "lm-grandtheatre", title: "哈尔滨大剧院如风塑雪峰落成松北文化岛", category: "建筑奇峰", summary: "2015年末造型如冰雪流线的哈尔滨大剧院惊艳开幕，擦亮联合国“音乐之城”名片。", desc: "建筑师马岩松汲取松花江冬雪风貌与苍凉曲线灵感，在江北自然湿地上建起纯白铝板双曲面缠绕外壳的哈尔滨大剧院（2015年末开幕），与2010年联合国授予的“音乐之城”徽号相映生辉。", significance: "当代冰城以顶尖现代建筑设计语汇向全球延续了这座城市延续百年的建筑艺术之梦。" },
    // 双亚冬之城 (dual_winter: 2016 .. 2026)
    { id: "ev-2016", year: 2016, eraId: "dual_winter", landmarkId: "lm-binzhoubridge", title: "百年滨洲铁路桥蝶变中东铁路公园观光步行桥", category: "遗产活化", summary: "2016年11月松花江新建铁路特大桥分流列车后，老江桥焕新开放全江景玻璃栈道。", desc: "服役一百一十三年的滨洲老江桥卸下重车货运使命后，于2016年11月保留历史铆钉钢梁改建为全天候免费步行的“中东铁路公园滨洲铁桥景区”，游人可踩透光玻璃道直俯足下松花江冰封碧流。", significance: "成为工业遗存活化与城市百年集体记忆传承的典范之作。" },
    { id: "ev-2018", year: 2018, eraId: "dual_winter", landmarkId: "lm-harbinstation", title: "哈尔滨站新建复原新艺术运动典雅立面全面投用", category: "百年复魅", summary: "2018年12月新哈尔滨站全站开通，优雅雕花拱窗重溯1904百年前最初站房美学。", desc: "历时多年大规模改造，2018年12月25日新哈尔滨站南北站房全面启用，设计摒弃生硬现代盒体而大胆致敬百年前新艺术运动（Art Nouveau）绿顶弧窗经典形制，并将高铁线路直引市中心。", significance: "当高铁列车缓缓停靠在百年前样式的优雅铁艺站台时，这座“火车拉来的城市”达成古今圆融。" },
    { id: "ev-2024", year: 2024, eraId: "dual_winter", landmarkId: "lm-icesnow", title: "“尔滨”冰雪热情惊艳全球，老道外与大世界爆红", category: "冰城新章", summary: "2023–2024冬哈尔滨热情暖心待客出圈，冰雪大世界雪花摩天轮与巴洛克市井再添魅力。", desc: "凭着冰雪大世界（2022起启用百米“雪花摩天轮”与恒温四季馆）极致的冰雕浪漫、满城免费红枣姜茶与人造月亮的真诚细节，“尔滨”热潮于2024年初春席卷海内外，中央大街、圣索菲亚与老道外华灯熙攘。", significance: "印证了寒冷严冬与炽热豪爽人情交织出的城市独特生命力与文旅大转型。" },
    { id: "ev-2025", year: 2025, eraId: "dual_winter", landmarkId: "lm-icesnow", title: "成功举办2025第九届亚冬会，“双亚冬之城”辉耀世界", category: "双亚冬城", summary: "2025年2月7–14日第九届亚洲冬季运动会在哈尔滨盛大举办，距1996恰廿九载重圆。", desc: "2025年2月，“冰雪同梦，亚洲同心”第九届亚洲冬季运动会主会场及火炬塔于哈尔滨冰雪大世界绚丽点燃！历1996年与2025年两次亚冬会及2022北京冬奥“奥运冠军之城”荣耀传承，九百年前按出虎水故土在今日再领亚洲冰雪荣光。", significance: "完成金上京—清驻防—铁路开埠—工业重镇—国际“双亚冬之城”跨越九百一十年的壮阔历程！" }
  ];

  // =========================================================================
  // 3. TOPOGRAPHIC CONTOURS (d3.contours) & VORONOI URBAN PARCELS
  // =========================================================================

  function computeTerrainContours() {
    const nx = 72, ny = 52;
    const vals = new Float64Array(nx * ny);
    const peaks = [
      { wgs: [127.09, 45.52], amp: 92, rx: 140, ry: 135 }, // 张广才岭余脉·小岭/金源东山
      { wgs: [127.14, 45.68], amp: 80, rx: 135, ry: 130 }, // 阿城—平山北部丘陵
      { wgs: [127.04, 45.40], amp: 76, rx: 120, ry: 120 }, // 松峰山方向余脉
      { wgs: [127.12, 45.82], amp: 60, rx: 130, ry: 110 }, // 二龙山方向丘陵
      { wgs: [126.645, 45.752], amp: 26, rx: 125, ry: 75 } // 秦家岗/南岗“龙脊”台地微丘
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
    if (pointInPoly(pt, SONGHUA_POLY) && !pointInPoly(pt, SUN_ISLAND_POLY)) return true;
    if (pointInPoly(pt, HULAN_POLY)) return true;
    if (pointInPoly(pt, ASHI_POLY)) return true;
    if (pointInPoly(pt, MAJIAGOU_POLY)) return true;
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
    const rand = mulberry32(19581001);
    const seeds = [];
    const meta = [];

    // 1. Jin Shangjing twin city courtyard wards (since 1115)
    const sjPts = [...WALL_SHANGJING_N, ...WALL_SHANGJING_S];
    const sjX = d3.extent(sjPts, (p) => p[0]);
    const sjY = d3.extent(sjPts, (p) => p[1]);
    for (let i = 0; i < 65; i++) {
      const px = sjX[0] + rand() * (sjX[1] - sjX[0]);
      const py = sjY[0] + rand() * (sjY[1] - sjY[0]);
      if (pointInPoly([px, py], WALL_SHANGJING_N) || pointInPoly([px, py], WALL_SHANGJING_S)) {
        seeds.push([px, py]);
        meta.push({ zone: "shangjing", since: 1115, until: 2026 });
      }
    }

    // 2. Qing Hulan (1734) & Alchuka (1756) garrison blocks
    [
      { wall: WALL_HULAN, since: 1734, count: 40 },
      { wall: WALL_ALCHUKA, since: 1756, count: 40 }
    ].forEach((grp) => {
      const exX = d3.extent(grp.wall, (p) => p[0]);
      const exY = d3.extent(grp.wall, (p) => p[1]);
      for (let i = 0; i < grp.count; i++) {
        const px = exX[0] + rand() * (exX[1] - exX[0]);
        const py = exY[0] + rand() * (exY[1] - exY[0]);
        if (pointInPoly([px, py], grp.wall)) {
          seeds.push([px, py]);
          meta.push({ zone: "hulan_alchuka", since: grp.since, until: 2026 });
        }
      }
    });

    // 3. Daoli & Nangang CER core districts (since 1898)
    const dlPoly = polyToAtlas([[126.605, 45.776], [126.648, 45.776], [126.652, 45.740], [126.605, 45.742]]);
    const dlX = d3.extent(dlPoly, (p) => p[0]);
    const dlY = d3.extent(dlPoly, (p) => p[1]);
    for (let i = 0; i < 240; i++) {
      const px = dlX[0] + rand() * (dlX[1] - dlX[0]);
      const py = dlY[0] + rand() * (dlY[1] - dlY[0]);
      seeds.push([px, py]);
      meta.push({ zone: "daoli_nangang", since: 1898, until: 2026 });
    }

    // 4. Laodaowai Fujiadian Chinese Baroque courtyards (since 1898)
    const dwPoly = polyToAtlas([[126.654, 45.792], [126.690, 45.792], [126.688, 45.764], [126.655, 45.764]]);
    const dwX = d3.extent(dwPoly, (p) => p[0]);
    const dwY = d3.extent(dwPoly, (p) => p[1]);
    for (let i = 0; i < 140; i++) {
      const px = dwX[0] + rand() * (dwX[1] - dwX[0]);
      const py = dwY[0] + rand() * (dwY[1] - dwY[0]);
      seeds.push([px, py]);
      meta.push({ zone: "daowai", since: 1898, until: 2026 });
    }

    // 5. Xiangfang & Modern Industrial Expansion (since 1950)
    const xfPoly = polyToAtlas([[126.665, 45.752], [126.710, 45.752], [126.710, 45.708], [126.665, 45.708]]);
    const xfX = d3.extent(xfPoly, (p) => p[0]);
    const xfY = d3.extent(xfPoly, (p) => p[1]);
    for (let i = 0; i < 100; i++) {
      const px = xfX[0] + rand() * (xfX[1] - xfX[0]);
      const py = xfY[0] + rand() * (xfY[1] - xfY[0]);
      seeds.push([px, py]);
      meta.push({ zone: "xiangfang_modern", since: 1950, until: 2026 });
    }

    // 6. Songbei & Qunli Modern Waterfronts (since 2004)
    [
      polyToAtlas([[126.525, 45.842], [126.605, 45.842], [126.605, 45.815], [126.525, 45.815]]),
      polyToAtlas([[126.535, 45.755], [126.578, 45.755], [126.578, 45.730], [126.535, 45.730]])
    ].forEach((mPoly) => {
      const mx = d3.extent(mPoly, (p) => p[0]);
      const my = d3.extent(mPoly, (p) => p[1]);
      for (let i = 0; i < 55; i++) {
        const px = mx[0] + rand() * (mx[1] - mx[0]);
        const py = my[0] + rand() * (my[1] - my[0]);
        seeds.push([px, py]);
        meta.push({ zone: "songbei_qunli", since: 2004, until: 2026 });
      }
    });

    const delaunay = d3.Delaunay.from(seeds);
    const voronoi = delaunay.voronoi([0, 0, GEO_W, GEO_H]);
    const parcels = [];

    for (let i = 0; i < seeds.length; i++) {
      const cell = voronoi.cellPolygon(i);
      if (!cell || cell.length < 4) continue;
      const ring = cell.slice(0, cell.length - 1);
      const c = polyCentroid(ring);
      let maxDist = 0;
      for (let k = 0; k < ring.length; k++) {
        const d = Math.hypot(ring[k][0] - c[0], ring[k][1] - c[1]);
        if (d > maxDist) maxDist = d;
      }
      if (maxDist > 26 || maxDist < 4) continue;

      const blockPoly = insetPoly(ring, 0.80);
      if (meta[i].zone === "shangjing" && !pointInPoly(c, WALL_SHANGJING_N) && !pointInPoly(c, WALL_SHANGJING_S)) continue;
      if (meta[i].zone === "hulan_alchuka" && !pointInPoly(c, WALL_HULAN) && !pointInPoly(c, WALL_ALCHUKA)) continue;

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
    const rand = mulberry32(19991224);
    const clusters = [];
    // Northeastern birches, Korean pines, spruces & Songhua riverside willows
    const groves = [
      { wgs: [127.08, 45.52], count: 14, kind: "pine", spread: 0.055 },
      { wgs: [127.11, 45.67], count: 12, kind: "birch", spread: 0.050 },
      { wgs: [127.02, 45.42], count: 10, kind: "pine", spread: 0.040 },
      { wgs: [126.585, 45.788], count: 10, kind: "willow", spread: 0.015 }, // Sun Island woods
      { wgs: [126.665, 45.845], count: 9, kind: "birch", spread: 0.025 },  // North Bank Tiger Park
      { wgs: [126.625, 45.777], count: 6, kind: "willow", spread: 0.009 }, // Stalin/Zhaolin riverside
      { wgs: [126.50, 45.95], count: 8, kind: "birch", spread: 0.045 },
      { wgs: [126.95, 45.53], count: 7, kind: "pine", spread: 0.025 }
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
  // 4. STATE, THEME PALETTES & VIEW PRESETS
  // =========================================================================

  const VIEW_PRESETS = {
    oldcity: { cx: ATLAS_CX - 35, cy: ATLAS_CY - 20, w: 500, h: 390, label: "老城商埠（道里·南岗·道外）" },
    urban: { cx: ATLAS_CX - 40, cy: ATLAS_CY - 25, w: 960, h: 720, label: "松江两岸主城区" },
    greater: { cx: 790, cy: 550, w: 1580, h: 1080, label: "大哈尔滨全境山河" },
    jinyuan: { cx: 1090, cy: 900, w: 460, h: 350, label: "金上京会宁府—阿城故地" }
  };

  const state = {
    year: 1958,
    selectedEventId: "ev-1958",
    selectedLandmarkId: "lm-floodtower",
    eventFilter: "all",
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
        waterRipple: "rgba(148, 200, 224, 0.25)",
        lakeFill: "#20425c",
        lakeStroke: "#588aa8",
        parcelJin: "rgba(176, 134, 72, 0.26)",
        parcelQing: "rgba(148, 122, 76, 0.25)",
        parcelDaoli: "rgba(132, 108, 70, 0.23)",
        parcelModern: "rgba(92, 122, 146, 0.21)",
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
        treeBirch: "#5b7e68",
        ink: "#ebe2cb",
        inkMuted: "#a89d86",
        cinnabar: "#e25849",
        gold: "#d8b060",
        roofJade: "#3b8071",
        roofTile: "#506578",
        roofGold: "#cca049",
        iceBlue: "#74b8d8",
        wallBody: "#d8cdb4",
        brickRed: "#b65a4a",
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
      parcelJin: "rgba(202, 156, 94, 0.32)",
      parcelQing: "rgba(212, 174, 122, 0.34)",
      parcelDaoli: "rgba(202, 166, 118, 0.28)",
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
      treeBirch: "#7ca27d",
      ink: "#2d2219",
      inkMuted: "#6c5b4a",
      cinnabar: "#a93026",
      gold: "#b88228",
      roofJade: "#2c6d5f",
      roofTile: "#4c5c68",
      roofGold: "#c28f32",
      iceBlue: "#6aa8c8",
      wallBody: "#ede2cb",
      brickRed: "#a94c3c",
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

  function addOnionDome(rc, parent, cx, baseY, rx, h, fill, stroke) {
    const tipY = baseY - h;
    const d = [
      `M ${cx - rx * 0.75} ${baseY}`,
      `C ${cx - rx * 1.15} ${baseY - h * 0.35}, ${cx - rx * 0.55} ${baseY - h * 0.65}, ${cx} ${tipY}`,
      `C ${cx + rx * 0.55} ${baseY - h * 0.65}, ${cx + rx * 1.15} ${baseY - h * 0.35}, ${cx + rx * 0.75} ${baseY} Z`
    ].join(" ");
    parent.appendChild(rc.path(d, {
      fill,
      fillStyle: "solid",
      stroke,
      strokeWidth: 0.95,
      roughness: 0.55
    }));
    // Orthodox cross / spire finial
    parent.appendChild(rc.line(cx, tipY, cx, tipY - 5.5, { stroke, strokeWidth: 1.0 }));
    parent.appendChild(rc.line(cx - 2, tipY - 3.5, cx + 2, tipY - 3.5, { stroke, strokeWidth: 0.9 }));
  }

  function drawRoughMonument(baseRc, lm, pal, year) {
    const seedTag = `${lm.id}-${year >= 2022 ? 5 : year >= 2018 ? 4 : year >= 1967 ? 3 : year >= 1923 ? 2 : year >= 1154 ? 1 : 0}`;
    const rc = createSeededRough(baseRc, hashSeed(seedTag));
    const g = createSvgEl("g", { class: "landmark-arch" });

    g.appendChild(createSvgEl("ellipse", {
      cx: 0, cy: 1.5, rx: 14, ry: 4.5,
      fill: pal.key === "dark" ? "rgba(0,0,0,0.45)" : "rgba(62,46,30,0.18)"
    }));

    const kind = lm.kind;

    if (kind === "shangjing") {
      // 金上京会宁府：1115..1153 皇家殿宇重阁；1154+ 白城土垣与 1997 金源博物馆飞檐
      if (year <= 1153 || (year >= 1173 && year <= 1214)) {
        addBodyBox(rc, g, 0, 1, 32, 4, pal.wallBody, pal.ink);
        addBodyBox(rc, g, 0, -3, 24, 7.5, pal.vermilion, pal.ink);
        addSwishRoof(rc, g, 0, -10.5, 30, 6.5, pal.roofGold, pal.ink);
        addBodyBox(rc, g, 0, -15, 14, 5, pal.vermilion, pal.ink);
        addSwishRoof(rc, g, 0, -20, 20, 5.5, pal.roofGold, pal.ink);
        g.appendChild(rc.line(-13, -10, -13, -15, { stroke: pal.gold, strokeWidth: 1.4 }));
        g.appendChild(rc.line(13, -10, 13, -15, { stroke: pal.gold, strokeWidth: 1.4 }));
        return g;
      }
      // 白城夯土城垣遗址 + 1997年仿古博物馆屋顶
      g.appendChild(rc.path(`M -17 2 L -14 -7 L 14 -7 L 17 2 Z`, {
        fill: "#c8b38c", fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95
      }));
      if (year >= 1997) {
        addBodyBox(rc, g, 0, -7, 16, 6, pal.wallBody, pal.ink);
        addSwishRoof(rc, g, 0, -13, 22, 5.5, pal.roofTile, pal.ink);
      } else {
        addBodyBox(rc, g, -9, -7, 5, 5, "#b39970", pal.ink);
        addBodyBox(rc, g, 9, -7, 5, 5, "#b39970", pal.ink);
      }
      return g;
    }

    if (kind === "yamen") {
      // 阿勒楚喀副都统署：清代旗营歇山衙署 + 旗杆
      addBodyBox(rc, g, -10, 1, 8, 6, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, -10, -5, 11, 4, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 10, 1, 8, 6, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, 10, -5, 11, 4, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 0, 1, 14, 8, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -7, 19, 5.5, pal.roofTile, pal.ink);
      g.appendChild(rc.line(14, 1, 14, -18, { stroke: pal.ink, strokeWidth: 1.1 }));
      g.appendChild(createSvgEl("polygon", { points: "14,-18 21,-15 14,-12", fill: pal.gold }));
      return g;
    }

    if (kind === "hulan") {
      // 呼兰古城与萧红故居：青砖古城墙垛 + 东北青砖四合宅院
      addBodyBox(rc, g, 0, 1, 24, 6.5, "#8b8378", pal.ink);
      addBodyBox(rc, g, -5, -5.5, 10, 6, pal.wallBody, pal.ink);
      addSwishRoof(rc, g, -5, -11.5, 13, 4.2, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 7, -5.5, 7, 5, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 7, -10.5, 10, 3.8, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "fort") {
      // 双城堡协领署：关外边屯双碉堡门楼
      addBodyBox(rc, g, 0, 1, 26, 7, pal.wallFill, pal.ink);
      addBodyBox(rc, g, -7, -6, 6, 7, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, -7, -13, 10, 3.8, pal.roofTile, pal.ink);
      addBodyBox(rc, g, 7, -6, 6, 7, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 7, -13, 10, 3.8, pal.roofTile, pal.ink);
      return g;
    }

    if (kind === "oldharbin") {
      // 香坊老哈尔滨：俄式木屋“木刻楞”与近代重工红砖厂房廓影
      addBodyBox(rc, g, -5, 1, 14, 9, "#a8794c", pal.ink);
      g.appendChild(rc.path(`M -13 -8 L -5 -16 L 3 -8 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95 }));
      if (year >= 1954) {
        addBodyBox(rc, g, 9, 1, 10, 11, pal.brickRed, pal.ink);
        g.appendChild(rc.path(`M 4 -10 L 6 -21 L 9 -21 L 10 -10 Z`, { fill: "#6e655d", fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.85 }));
      }
      return g;
    }

    if (kind === "zhongyang") {
      // 中央大街：巴洛克弯弧洋楼群 + 绿圆顶角楼 + 面包石长阶
      addBodyBox(rc, g, -6, 1, 14, 13, pal.wallBody, pal.ink);
      g.appendChild(rc.path(`M -14 -12 Q -6 -19 2 -12 Z`, { fill: pal.roofGold, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      addBodyBox(rc, g, 7, 1, 12, 16, "#d9c49e", pal.ink);
      addOnionDome(rc, g, 7, -15, 5.5, 9, pal.roofJade, pal.ink);
      // Cobblestone road hint
      g.appendChild(rc.line(-15, 2.5, 15, 2.5, { stroke: pal.ink, strokeWidth: 1.5, roughness: 0.4 }));
      return g;
    }

    if (kind === "baroque") {
      // 老道外·中华巴洛克：欧式巴洛克弧形山花临街门脸 + 内里中式青砖灰瓦院落
      addBodyBox(rc, g, 4, 1, 14, 10, "#8d837a", pal.ink);
      addSwishRoof(rc, g, 4, -9, 16, 4.5, pal.roofTile, pal.ink);
      addBodyBox(rc, g, -4, 1, 16, 15, "#e0ccb0", pal.ink);
      g.appendChild(rc.path(`M -12 -14 Q -4 -25 4 -14 Z`, { fill: pal.gold, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95 }));
      g.appendChild(createSvgEl("path", { d: "M -7 1 L -7 -6 A 3 3 0 0 1 -1 -6 L -1 1 Z", fill: pal.ink }));
      return g;
    }

    if (kind === "hrbstation") {
      // 哈尔滨站：1899..1959 & 2018+ 绿顶新艺术运动（Art Nouveau）立面；1960..2017 现代钟楼站房
      if (year >= 1960 && year <= 2017) {
        addBodyBox(rc, g, 0, 1, 30, 12, "#7e8a96", pal.ink);
        addBodyBox(rc, g, 0, -11, 10, 9, "#98a4b0", pal.ink);
        g.appendChild(createSvgEl("circle", { cx: 0, cy: -15.5, r: 3, fill: pal.paper, stroke: pal.ink, "stroke-width": 0.9 }));
        g.appendChild(rc.line(-16, 3.5, 16, 3.5, { stroke: pal.ink, strokeWidth: 1.2 }));
        return g;
      }
      addBodyBox(rc, g, 0, 1, 30, 12, "#d8cfb8", pal.ink);
      g.appendChild(rc.path(`M -14 -11 Q -8 -17 -3 -11 L 3 -11 Q 8 -17 14 -11 Z`, {
        fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95
      }));
      // Center curved Art Nouveau clock gable + tall arch window
      g.appendChild(rc.path(`M -5 -11 Q 0 -22 5 -11 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0 }));
      g.appendChild(createSvgEl("path", { d: "M -3 1 L -3 -8 A 3 3 0 0 1 3 -8 L 3 1 Z", fill: pal.gold }));
      g.appendChild(rc.line(-17, 3.5, 17, 3.5, { stroke: pal.ink, strokeWidth: 1.2 }));
      return g;
    }

    if (kind === "nicholas") {
      // 圣尼古拉教堂旧址：1900..1966 全木八角帐篷顶（喇嘛台）；1967+ 红博广场环形纪念基座
      if (year >= 1967) {
        g.appendChild(rc.ellipse(0, 1, 24, 7, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
        addBodyBox(rc, g, 0, 0, 12, 6, pal.brickRed, pal.ink);
        g.appendChild(rc.line(0, -6, 0, -16, { stroke: pal.cinnabar, strokeWidth: 2.0 }));
        return g;
      }
      addBodyBox(rc, g, 0, 1, 20, 11, "#9a7148", pal.ink);
      g.appendChild(rc.path(`M -11 -10 L -3 -26 L 3 -26 L 11 -10 Z`, {
        fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95
      }));
      addOnionDome(rc, g, 0, -26, 3.5, 8.5, pal.roofGold, pal.ink);
      return g;
    }

    if (kind === "trussbridge") {
      // 滨洲铁路桥（老江桥）：三连拱抛物线铆钉钢桁架 + 江墩
      const bg = createSvgEl("g", { transform: "rotate(-10)" });
      bg.appendChild(rc.line(-28, 0, 28, 0, { stroke: pal.ink, strokeWidth: 2.6 }));
      [-16, 0, 16].forEach((sx) => {
        bg.appendChild(rc.path(`M ${sx - 8} 0 Q ${sx} -11 ${sx + 8} 0`, {
          fill: "none", stroke: year >= 2016 ? pal.gold : pal.ink, strokeWidth: 1.4
        }));
      });
      [-14, 0, 14].forEach((px) => {
        bg.appendChild(rc.line(px, 0, px, 6.5, { stroke: pal.ink, strokeWidth: 2.2 }));
      });
      g.appendChild(bg);
      return g;
    }

    if (kind === "sophia") {
      // 圣索菲亚教堂：1907..1922 木构小堂；1923+ 宏伟红砖拜占庭教堂+巨型墨绿洋葱头主穹顶
      if (year <= 1922) {
        addBodyBox(rc, g, 0, 1, 16, 9, "#a27549", pal.ink);
        g.appendChild(rc.path(`M -9 -8 L 0 -17 L 9 -8 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
        addOnionDome(rc, g, 0, -17, 3.2, 6, pal.roofGold, pal.ink);
        return g;
      }
      addBodyBox(rc, g, 0, 1, 26, 13, pal.brickRed, pal.ink);
      // Central drum + grand emerald onion dome
      addBodyBox(rc, g, 0, -12, 11, 7, pal.brickRed, pal.ink);
      addOnionDome(rc, g, 0, -19, 7.5, 13, pal.roofJade, pal.ink);
      // Left front belfry spire & right tent spire
      addBodyBox(rc, g, -10.5, -10, 5.5, 6, pal.brickRed, pal.ink);
      addOnionDome(rc, g, -10.5, -16, 3.2, 7.5, pal.roofJade, pal.ink);
      addBodyBox(rc, g, 10.5, -10, 5.5, 6, pal.brickRed, pal.ink);
      addOnionDome(rc, g, 10.5, -16, 3.2, 7.5, pal.roofJade, pal.ink);
      return g;
    }

    if (kind === "sunisland") {
      // 太阳岛：俄式木刻楞小别墅 + 绿树阳伞 + 石拱桥
      addBodyBox(rc, g, 3, 1, 15, 8.5, "#bd8a52", pal.ink);
      g.appendChild(rc.path(`M -6 -7.5 L 3 -16 L 12 -7.5 Z`, { fill: pal.brickRed, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95 }));
      g.appendChild(rc.circle(-11, -5, 8.5, { fill: pal.treeBirch, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.75 }));
      return g;
    }

    if (kind === "hit") {
      // 哈尔滨工业大学主楼：对称列柱翼楼 + 崇高阶梯尖塔
      addBodyBox(rc, g, 0, 1, 30, 10, "#dfd2ba", pal.ink);
      addBodyBox(rc, g, 0, -9, 12, 9, "#d2c3a7", pal.ink);
      addBodyBox(rc, g, 0, -18, 7, 7, "#c9b796", pal.ink);
      g.appendChild(rc.path(`M -3.5 -25 L 0 -36 L 3.5 -25 Z`, { fill: pal.roofGold, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      g.appendChild(rc.line(0, -36, 0, -40, { stroke: pal.gold, strokeWidth: 1.3 }));
      return g;
    }

    if (kind === "temple") {
      // 极乐寺：三层红柱琉璃大雄宝殿 + 右侧七级八角佛塔
      addBodyBox(rc, g, -4, 1, 18, 7, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, -4, -6, 22, 5.5, pal.roofGold, pal.ink);
      addSwishRoof(rc, g, -4, -11, 15, 4.2, pal.roofGold, pal.ink);
      let py = 1;
      for (let t = 0; t < 5; t++) {
        const w = 7.5 - t * 0.8;
        addBodyBox(rc, g, 11, py, w, 3.2, pal.wallBody, pal.ink);
        addSwishRoof(rc, g, 11, py - 3.2, w + 3, 2.5, pal.roofTile, pal.ink, 0.4);
        py -= 5.2;
      }
      g.appendChild(rc.line(11, py, 11, py - 4, { stroke: pal.gold, strokeWidth: 1.3 }));
      return g;
    }

    if (kind === "memorial731") {
      // 731遗址：沉肃深岩灰裂痕立方“黑盒”纪念碑 + 废墟高耸砖囱残影
      g.appendChild(rc.path(`M -15 1 L -12 -11 L 12 -11 L 15 1 Z`, {
        fill: "#4a4e54", fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      addBodyBox(rc, g, 10, -4, 4.5, 19, "#6a4842", pal.ink);
      g.appendChild(rc.line(0, -11, 2, -2, { stroke: pal.paper, strokeWidth: 1.2 }));
      return g;
    }

    if (kind === "zhaolin") {
      // 兆麟公园：古典园林歇山亭阁；1963+ 增辉晶莹宝塔冰灯
      addBodyBox(rc, g, -6, 1, 12, 7, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, -6, -6, 16, 5, pal.roofJade, pal.ink);
      if (year >= 1963) {
        g.appendChild(rc.path(`M 5 1 L 8 -22 L 11 -22 L 14 1 Z`, {
          fill: pal.iceBlue, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9
        }));
        g.appendChild(createSvgEl("circle", { cx: 9.5, cy: -25, r: 2.2, fill: pal.gold }));
      } else {
        g.appendChild(rc.circle(9, -4, 8, { fill: pal.treeWillow || pal.treeBirch, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.7 }));
      }
      return g;
    }

    if (kind === "heu") {
      // 哈工程（哈军工）：端庄大屋顶绿瓦复古重檐大楼（31/41号楼风格）
      addBodyBox(rc, g, 0, 1, 30, 11, "#dfd6c0", pal.ink);
      addSwishRoof(rc, g, 0, -10, 34, 6.5, pal.roofJade, pal.ink);
      addBodyBox(rc, g, 0, -13, 12, 6, pal.vermilion, pal.ink);
      addSwishRoof(rc, g, 0, -19, 16, 5.5, pal.roofJade, pal.ink);
      return g;
    }

    if (kind === "floodtower") {
      // 防洪胜利纪念塔：半圆列柱廊拱卫高耸白色工农抗洪群雕石柱
      g.appendChild(rc.path(`M -16 1 Q 0 -7 16 1`, { fill: "none", stroke: pal.wallBody, strokeWidth: 4.5 }));
      g.appendChild(rc.path(`M -16 1 Q 0 -7 16 1`, { fill: "none", stroke: pal.ink, strokeWidth: 1.0 }));
      [-12, -8, 8, 12].forEach((cx) => {
        g.appendChild(rc.line(cx, 0, cx, -11, { stroke: pal.wallBody, strokeWidth: 2.2 }));
        g.appendChild(rc.line(cx, 0, cx, -11, { stroke: pal.ink, strokeWidth: 0.7 }));
      });
      g.appendChild(rc.path(`M -3.8 1 L -2.8 -33 L 2.8 -33 L 3.8 1 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      addBodyBox(rc, g, 0, -33, 7, 4.5, pal.cinnabar, pal.ink);
      return g;
    }

    if (kind === "highwaybridge") {
      // 松花江公路大桥
      const bg = createSvgEl("g", { transform: "rotate(-10)" });
      bg.appendChild(rc.line(-28, 0, 28, 0, { stroke: pal.ink, strokeWidth: 3.2 }));
      bg.appendChild(rc.line(-28, -2, 28, -2, { stroke: pal.wallBody, strokeWidth: 1.4 }));
      [-18, -6, 6, 18].forEach((px) => {
        bg.appendChild(rc.line(px, 0, px, 7, { stroke: pal.ink, strokeWidth: 2.4 }));
      });
      g.appendChild(bg);
      return g;
    }

    if (kind === "tigerpark") {
      // 东北虎林园：林原木栈瞭望台 + 跃虎廓影
      addBodyBox(rc, g, -8, 1, 7, 13, "#8b6343", pal.ink);
      addSwishRoof(rc, g, -8, -12, 12, 4.5, pal.roofGold, pal.ink);
      g.appendChild(rc.path(`M 0 0 Q 6 -6 14 -3 L 17 -1 L 12 1 Z`, { fill: pal.gold, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.9 }));
      return g;
    }

    if (kind === "icesnow") {
      // 冰雪大世界：水晶冰堡双塔，2022+ 增矗 120米雪花摩天轮
      g.appendChild(rc.path(`M -16 1 L -13 -16 L -9 -24 L -5 -16 L 0 -10 L 6 -28 L 11 -16 L 15 1 Z`, {
        fill: pal.iceBlue, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95
      }));
      if (year >= 2022) {
        const cy = -18, r = 10.5;
        g.appendChild(rc.circle(12, cy, r * 2, { stroke: pal.cinnabar, strokeWidth: 1.5, roughness: 0.4 }));
        g.appendChild(rc.line(12, cy, 8, 1, { stroke: pal.ink, strokeWidth: 1.2 }));
        g.appendChild(rc.line(12, cy, 16, 1, { stroke: pal.ink, strokeWidth: 1.2 }));
      }
      return g;
    }

    if (kind === "dragontower") {
      // 336米龙塔：八棱渐变红白钢塔身 + 云霄飞碟观光球 + 高耸天线
      g.appendChild(rc.path(`M -6 1 L -2.2 -30 L 2.2 -30 L 6 1 Z`, {
        fill: pal.cinnabar, fillStyle: "hachure", hachureGap: 3.5, stroke: pal.ink, strokeWidth: 1.0
      }));
      g.appendChild(rc.circle(0, -24, 9, { fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0 }));
      g.appendChild(rc.line(0, -30, 0, -44, { stroke: pal.gold, strokeWidth: 1.5 }));
      return g;
    }

    if (kind === "civic") {
      // 松北区市政中心：对称古典柱廊与圆顶大会堂
      addBodyBox(rc, g, 0, 1, 30, 10, pal.wallBody, pal.ink);
      g.appendChild(rc.path(`M -9 -9 Q 0 -19 9 -9 Z`, { fill: pal.roofJade, fillStyle: "solid", stroke: pal.ink, strokeWidth: 0.95 }));
      return g;
    }

    if (kind === "suspensionbridge") {
      // 阳明滩大桥：巨型双A字白塔自锚式悬索
      const bg = createSvgEl("g", { transform: "rotate(-10)" });
      bg.appendChild(rc.line(-28, 0, 28, 0, { stroke: pal.ink, strokeWidth: 2.8 }));
      [-11, 11].forEach((px) => {
        bg.appendChild(rc.path(`M ${px - 3.5} 3 L ${px} -22 L ${px + 3.5} 3`, {
          fill: "none", stroke: pal.wallBody, strokeWidth: 2.4
        }));
        bg.appendChild(rc.path(`M ${px - 3.5} 3 L ${px} -22 L ${px + 3.5} 3`, {
          fill: "none", stroke: pal.ink, strokeWidth: 0.9
        }));
      });
      bg.appendChild(rc.path(`M -26 0 Q -11 -22 0 -8 Q 11 -22 26 0`, { fill: "none", stroke: pal.gold, strokeWidth: 1.0 }));
      g.appendChild(bg);
      return g;
    }

    if (kind === "hsrstation") {
      // 哈尔滨西站：展翅大跨流线白色高铁站房
      g.appendChild(rc.path(`M -20 1 L -15 -10 Q 0 -18 15 -10 L 20 1 Z`, {
        fill: pal.wallBody, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.0
      }));
      addSwishRoof(rc, g, 0, -10, 36, 6, pal.roofTile, pal.ink);
      return g;
    }

    // grandtheatre (哈尔滨大剧院：如风塑雪峰卧于湿地)
    g.appendChild(rc.path(`M -22 1 Q -12 -18 -2 -14 Q 8 -20 22 1 Z`, {
      fill: pal.paper, fillStyle: "solid", stroke: pal.ink, strokeWidth: 1.1
    }));
    g.appendChild(rc.path(`M -12 -10 Q 0 -3 12 -9`, { fill: "none", stroke: pal.iceBlue, strokeWidth: 1.2 }));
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

    // 2. #layer-contours (Zhangguangcai foothills & Longji terrace mineral washes)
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

    // 3. #layer-water (Songhua River, Sun Island, Hulan, Ashi, Majiagou, 5 wetlands + ripples & vessels)
    const gWater = viewport.select("#layer-water").html("");
    const lineGen = d3.line().curve(d3.curveCatmullRomClosed.alpha(0.5));

    // Tributaries first
    [HULAN_POLY, ASHI_POLY, MAJIAGOU_POLY].forEach((poly) => {
      gWater.append("path")
        .attr("d", lineGen(poly))
        .attr("fill", pal.waterFill)
        .attr("stroke", pal.lakeStroke)
        .attr("stroke-width", 1.1);
    });

    // Main Songhua River & carved Sun Island
    gWater.append("path")
      .attr("d", lineGen(SONGHUA_POLY))
      .attr("fill", pal.waterFill)
      .attr("stroke", pal.lakeStroke)
      .attr("stroke-width", 1.5);

    gWater.append("path")
      .attr("d", lineGen(SUN_ISLAND_POLY))
      .attr("fill", pal.paper)
      .attr("stroke", pal.lakeStroke)
      .attr("stroke-width", 1.1);

    // Subtle Songhua River wave ripples
    const randW = mulberry32(195709);
    for (let i = 0; i < 32; i++) {
      const rx = 250 + randW() * 1150;
      const ry = 180 + randW() * 520;
      if (pointInPoly([rx, ry], SONGHUA_POLY) && !pointInPoly([rx, ry], SUN_ISLAND_POLY)) {
        gWater.append("path")
          .attr("d", `M ${rx - 14} ${ry} Q ${rx - 7} ${ry - 2.5} ${rx} ${ry} Q ${rx + 7} ${ry + 2.5} ${rx + 14} ${ry}`)
          .attr("fill", "none")
          .attr("stroke", pal.waterRipple)
          .attr("stroke-width", 1.1);
      }
    }

    // Wooden sail boats & Songhua river vessels
    const boatPts = [[126.555, 45.768], [126.648, 45.802], [126.730, 45.845], [126.860, 45.892]].map(lonLatToAtlas);
    boatPts.forEach((bp) => {
      const bg = gWater.append("g").attr("transform", `translate(${bp[0]},${bp[1]})`);
      bg.append("path").attr("d", "M -7 1 Q 0 4 7 1 L 5 -1 L -5 -1 Z").attr("fill", pal.wallFill).attr("stroke", pal.ink).attr("stroke-width", 0.7);
      bg.append("path").attr("d", "M 0 -1 L 0 -9 L 5 -3 Z").attr("fill", pal.paper).attr("stroke", pal.ink).attr("stroke-width", 0.65);
    });

    // Five wetland lakes
    LAKES.forEach((lk) => {
      gWater.append("path")
        .attr("class", "atlas-lake")
        .attr("data-since", lk.since)
        .attr("d", lineGen(lk.poly))
        .attr("fill", pal.lakeFill)
        .attr("stroke", pal.lakeStroke)
        .attr("stroke-width", 1.0);
    });

    // 4. #layer-trees (Northeastern pine, birch & willow clusters)
    const gTrees = viewport.select("#layer-trees").html("");
    TREE_CLUSTERS.forEach((t) => {
      const node = rc.circle(t.pos[0], t.pos[1], t.r * 2, {
        seed: t.seed || 77,
        fill: t.kind === "pine" ? pal.treeFill : pal.treeBirch,
        fillStyle: "solid",
        stroke: pal.ink,
        strokeWidth: 0.6,
        roughness: 1.1
      });
      gTrees.node().appendChild(node);
    });

    // 5. Curved river watermark label along Songhua River in #layer-geotext
    const gGeoText = viewport.select("#layer-geotext").html("");
    const defs = svg.select("#geoPathDefs").html("");
    const songCurve = d3.line().curve(d3.curveCatmullRom)(
      polyToAtlas([[126.44, 45.756], [126.625, 45.792], [126.740, 45.845], [126.920, 45.915]])
    );
    defs.append("path").attr("id", "songhuaTextCurve").attr("d", songCurve);
    const tEl = gGeoText.append("text")
      .attr("fill", pal.lakeStroke)
      .attr("font-size", "16px")
      .attr("letter-spacing", "14px")
      .attr("opacity", 0.78)
      .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
      .style("pointer-events", "none");
    tEl.append("textPath").attr("href", "#songhuaTextCurve").attr("startOffset", "42%").text("松  花  江  水  道");
  }

  function getStructureKey(year) {
    const visibleLmIds = LANDMARKS
      .filter((lm) => year >= lm.since && (!lm.until || year <= lm.until))
      .map((lm) => lm.id)
      .join(",");
    const sjState = (year <= 1153 || (year >= 1173 && year <= 1214)) ? "active" : (year >= 1997 ? "museum" : "ruin");
    const hulanWall = year >= 1734 ? (year <= 1911 ? "wall" : "trace") : "none";
    const alWall = year >= 1756 ? (year <= 1911 ? "wall" : "trace") : "none";
    const hrbStState = year >= 2018 ? "revived" : year >= 1960 ? "mod" : "orig";
    const nicState = year >= 1967 ? "plaza" : "church";
    const sophState = year >= 1923 ? "grand" : "wood";
    const zlState = year >= 1963 ? "ice" : "park";
    const iceState = year >= 2022 ? "wheel" : "castle";
    const binState = year >= 2016 ? "park" : "rail";
    const qfState = year >= 1954 ? "ind" : "log";
    const qunliOn = year >= 2008 ? 1 : 0;
    const roadBucket =
      year >= 2013 ? 7 :
      year >= 2012 ? 6 :
      year >= 2011 ? 5 :
      year >= 1986 ? 4 :
      year >= 1905 ? 3 :
      year >= 1898 ? 2 :
      year >= 1734 ? 1 : 0;
    return `${visibleLmIds}|${sjState}|${hulanWall}|${alWall}|${hrbStState}|${nicState}|${sophState}|${zlState}|${iceState}|${binState}|${qfState}|${qunliOn}|${roadBucket}`;
  }

  function renderEpochStructures(year, pal) {
    viewport.selectAll(".atlas-lake").style("display", function () {
      return year >= Number(this.getAttribute("data-since")) ? null : "none";
    });

    // 1. #layer-parcels (D3 Voronoi historical wards & courtyards)
    const gParcels = viewport.select("#layer-parcels").html("");
    const activeParcels = VORONOI_PARCELS.filter((p) => year >= p.since && year <= p.until);
    activeParcels.forEach((p) => {
      let fill = pal.parcelDaoli;
      if (p.zone === "shangjing") fill = pal.parcelJin;
      else if (p.zone === "hulan_alchuka") fill = pal.parcelQing;
      else if (p.zone === "songbei_qunli" || p.zone === "xiangfang_modern") fill = pal.parcelModern;

      const dOuter = "M " + p.poly.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";
      gParcels.append("path")
        .attr("d", dOuter)
        .attr("fill", fill)
        .attr("stroke", pal.parcelStroke)
        .attr("stroke-width", 0.55);

      if (p.zone !== "songbei_qunli" && p.tone > 0.25) {
        const dIn = "M " + p.courtyard.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";
        gParcels.append("path").attr("d", dIn).attr("fill", pal.courtyard);
      }
    });

    // 2. #layer-roads (post roads, CER, avenues, modern highways, HSR)
    const gRoads = viewport.select("#layer-roads").html("");
    const roadCurve = d3.line().curve(d3.curveCatmullRom.alpha(0.5));
    ROADS.filter((r) => year >= r.since).forEach((r) => {
      const pathD = roadCurve(r.ptsAtlas);
      if (r.type === "rail") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadRail).attr("stroke-width", 2.0);
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.paper).attr("stroke-width", 1.1).attr("stroke-dasharray", "3 4");
      } else if (r.type === "postroad") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadPost).attr("stroke-width", 1.5).attr("stroke-dasharray", "5 4");
      } else if (r.type === "avenue") {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadAvenue).attr("stroke-width", 2.2).attr("opacity", 0.80);
      } else {
        gRoads.append("path").attr("d", pathD).attr("fill", "none").attr("stroke", pal.roadModern).attr("stroke-width", 2.2).attr("opacity", 0.72);
      }
    });

    // 3. #layer-walls (Jin Shangjing Double-City + Hulan + Alchuka garrisons)
    const gWalls = viewport.select("#layer-walls").html("");
    const wallClosed = (pts) => "M " + pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" L ") + " Z";

    const sjActive = (year <= 1153) || (year >= 1173 && year <= 1214);
    [WALL_SHANGJING_N, WALL_SHANGJING_S, WALL_SHANGJING_PALACE].forEach((wp, idx) => {
      const d = wallClosed(wp);
      if (sjActive) {
        gWalls.append("path").attr("d", d).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", idx === 2 ? 2.4 : 3.2);
        gWalls.append("path").attr("d", d).attr("fill", "none").attr("stroke", pal.gold).attr("stroke-width", idx === 2 ? 1.1 : 1.3);
      } else {
        gWalls.append("path").attr("d", d).attr("fill", "none").attr("stroke", pal.wallTrace).attr("stroke-width", 1.4).attr("stroke-dasharray", "4 4");
      }
    });

    if (year >= 1734) {
      const hd = wallClosed(WALL_HULAN);
      if (year <= 1911) {
        gWalls.append("path").attr("d", hd).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", 3.0);
        gWalls.append("path").attr("d", hd).attr("fill", "none").attr("stroke", pal.wallFill).attr("stroke-width", 1.4);
      } else {
        gWalls.append("path").attr("d", hd).attr("fill", "none").attr("stroke", pal.wallTrace).attr("stroke-width", 1.3).attr("stroke-dasharray", "4 4");
      }
    }

    if (year >= 1756) {
      const ad = wallClosed(WALL_ALCHUKA);
      if (year <= 1911) {
        gWalls.append("path").attr("d", ad).attr("fill", "none").attr("stroke", pal.wallInk).attr("stroke-width", 3.0);
        gWalls.append("path").attr("d", ad).attr("fill", "none").attr("stroke", pal.wallFill).attr("stroke-width", 1.4);
      } else {
        gWalls.append("path").attr("d", ad).attr("fill", "none").attr("stroke", pal.wallTrace).attr("stroke-width", 1.3).attr("stroke-dasharray", "4 4");
      }
    }

    // 4. #layer-landmarks (All visible 2.5D architectural drawings)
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
    const priorityIds = new Set(["lm-sophia", "lm-zhongyang", "lm-floodtower", "lm-shangjing", "lm-daowai", "lm-harbinstation"]);
    const orderedLm = visibleLm.slice().sort((a, b) => {
      if (a.id === activeLmId) return -1;
      if (b.id === activeLmId) return 1;
      if (priorityIds.has(a.id) && !priorityIds.has(b.id)) return -1;
      if (!priorityIds.has(a.id) && priorityIds.has(b.id)) return 1;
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

    // Priority 2: Classical Harbin Geographic Region Plaques
    const regions = [
      { label: "松 花 江", pos: lonLatToAtlas([126.78, 45.862]), color: pal.lakeStroke },
      { label: "太 阳 岛", pos: lonLatToAtlas([126.578, 45.788]), color: pal.treeFill },
      { label: "呼 兰 河", pos: lonLatToAtlas([126.47, 45.97]), color: pal.lakeStroke },
      { label: "阿 什 河（按出虎水）", pos: lonLatToAtlas([126.91, 45.65]), color: pal.lakeStroke },
      { label: "张 广 才 岭 余 脉", pos: lonLatToAtlas([127.08, 45.63]), color: pal.treeFill }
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

    // Priority 3: Historic Harbin Quarter plaques when zoomed in near Old City
    if (state.year >= 1898 && t.k >= 1.50) {
      HISTORIC_QUARTERS.forEach((q) => {
        const [sx, sy] = t.apply(q.pos);
        if (sx < 24 || sx > screenW - 24 || sy < 24 || sy > screenH - 24) return;
        const slot = tryPlaceLabel(sx, sy, q.name, { fontSize: 12, offsets: [[0, -16], [30, 0], [0, 16], [-30, 0]] });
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
          .text(q.name);
      });
    }
  }

  function renderScrollFrame(pal) {
    const gFrame = svg.select("#layer-scroll-frame").html("").style("pointer-events", "none");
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

    // Traditional cinnabar seal cartouche "松花舆图" at safe top-right margin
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
        .text("松");
      seal.append("text")
        .attr("x", 35).attr("y", 41).attr("text-anchor", "middle")
        .attr("font-size", "14px").attr("font-weight", "700").attr("fill", pal.sealInk)
        .style("font-family", "'Noto Serif SC', 'Songti SC', serif")
        .text("花");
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
    const k = Math.max(state.transform.k, minScale || 1.9);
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
      state.year <= 1153 ? "金上京会宁府" :
      state.year <= 1234 ? "金上京路故都" :
      state.year <= 1368 ? "元开元路·按出虎水" :
      state.year <= 1643 ? "明奴儿干都司卫所" :
      state.year <= 1904 ? "清阿勒楚喀·呼兰驻防" :
      state.year <= 1925 ? "清/民滨江厅·中东铁路枢纽" :
      state.year <= 1931 ? "东省特别区·哈尔滨特别市" :
      state.year <= 1945 ? "伪满洲国沦陷期" :
      state.year <= 1953 ? "全国最早解放的大城市·哈尔滨" :
      state.year <= 1999 ? "黑龙江省会·共和国工业摇篮" :
      state.year <= 2015 ? "冰城·松花江跨江大都市" : "双亚冬之城·国际冰城";

    const hudY = document.getElementById("hudYear");
    const hudC = document.getElementById("hudCityName");
    if (hudY) hudY.textContent = formatYear(state.year);
    if (hudC) hudC.textContent = `${era.name} · ${cityLabel}`;

    const mp = document.getElementById("metricPattern");
    const mb = document.getElementById("metricBridges");
    if (mp) mp.textContent = era.pattern;
    if (mb) mb.textContent = era.bridges;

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
      { key: "contours", label: "张广才岭及南岗等高线" },
      { key: "parcels", label: "坊巷街廓沃罗诺伊区块" },
      { key: "water", label: "松花江·太阳岛·呼兰河·阿什河" },
      { key: "roads", label: "古驿道·中东铁路·高铁地铁" },
      { key: "walls", label: "金上京双城及清八旗城垣" },
      { key: "trees", label: "东北红松·白桦·江柳点景" },
      { key: "landmarks", label: `手绘实景地标立面 (${LANDMARKS.length})` },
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
    state.year = Math.max(1115, Math.min(2026, Math.round(y)));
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
      if (lm) focusOnPoint(lm.pos, lm.focus === "oldcity" ? 2.0 : 1.35);
    }
  }

  function selectLandmark(landmarkId, shouldPan) {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    state.selectedLandmarkId = lm.id;
    const related = EVENTS.filter((e) => e.landmarkId === lm.id);
    const best = related.slice().reverse().find((e) => e.year <= state.year) || related[0] || null;
    state.selectedEventId = best ? best.id : null;
    updateDetailPanels();
    renderMap();
    renderEventList();
    renderLandmarkList();
    if (shouldPan) focusOnPoint(lm.pos, lm.focus === "oldcity" ? 2.05 : 1.40);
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
        if (lm) focusOnPoint(lm.pos, 2.05);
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
        const nearest = EVENTS.reduce((best, ev) => (Math.abs(ev.year - y) < Math.abs(best.year - y) ? ev : best), EVENTS[0]);
        if (Math.abs(nearest.year - y) <= 2) {
          state.selectedEventId = nearest.id;
          state.selectedLandmarkId = nearest.landmarkId;
          updateDetailPanels();
        }
        setYear(y, false);
      });
    }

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
  globalThis.__HARBIN_ATLAS__ = {
    ERAS,
    LANDMARKS,
    EVENTS,
    LAKES,
    HISTORIC_QUARTERS,
    WALL_SHANGJING_N,
    WALL_SHANGJING_S,
    WALL_SHANGJING_PALACE,
    WALL_HULAN,
    WALL_ALCHUKA,
    SONGHUA_POLY,
    SUN_ISLAND_POLY,
    HULAN_POLY,
    ASHI_POLY,
    MAJIAGOU_POLY,
    D3_CONTOURS,
    VORONOI_PARCELS,
    TREE_CLUSTERS,
    getEraForYear,
    lonLatToAtlas,
    pointInPoly,
    getState: () => state
  };

  function init() {
    updateCanvasDimensions();
    buildTimelineControls();
    renderLayerToggles();
    bindUIEvents();
    const fAllBtn = document.getElementById("filterAllEvents");
    if (fAllBtn) fAllBtn.textContent = `全部 (${EVENTS.length})`;
    focusRegion("urban", true);
    selectEvent("ev-1958", false);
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
