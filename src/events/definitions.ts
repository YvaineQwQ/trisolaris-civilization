/**
 * 随机事件内容库 v3（规格：docs/EXPANSION_V3.md §2）。
 *
 * 结构约定（tests/systems/events.test.ts 会逐条校验）：
 *  - 8 类别 environment / society / politics / science / industry / space / mystery / hazard；
 *  - 覆盖 E1–E5，每事件 2–3 个选择（部分带 requirements），每选择有 outcome 与 effects；
 *  - short 20–40 字、body 120–220 字；illustration 固定 "events/<id>.jpg"（art-agent 按 id 出图）；
 *  - followUps 只引用本文件内真实存在的事件 id，delayTurns 1–4；
 *  - 数值硬上限：人口 ±8%、稳定度 ±12、资源 ±8%（基础容量）、政治资本 ±15（system 侧再夹一次）。
 *
 * 事件链 / 概率乘数见 src/events/system.ts 的 CHAIN_INFLUENCE 与 docs/EVENTS.md。
 */
import { EVENT_EFFECT_SCALE } from "../core/balance";
import { clamp } from "../core/math";
import { BASE_RESOURCE_CAPACITY } from "../civilization/resources";
import { POLITICS_EVENT_DEFS } from "./politics-events";
import type {
  EventCategory,
  EventChoiceDef,
  EventEffects,
  EventFollowUpDef,
  EventRequirement,
  GameEventDef,
  PoliticsBuffSeed,
} from "../core/types";

/** 8 类事件的玩家可见名称。 */
export const EVENT_CATEGORY_NAMES: Record<EventCategory, string> = {
  environment: "环境",
  society: "社会",
  politics: "政治",
  science: "科学",
  industry: "工业",
  space: "航天",
  mystery: "神秘",
  hazard: "灾害",
};

/** 概率修正 tag 的中文名称（eventModifiersView / UI 直接展示）。 */
export const TAG_LABELS: Record<string, string> = {
  heat: "酷热",
  cold: "严寒",
  storm: "风暴",
  flood: "洪涝",
  drought: "干旱",
  dark: "长夜",
  radiation: "辐照",
  meteor: "陨星",
  quake: "地动",
  plague: "疫病",
  fire: "火灾",
  fear: "恐惧",
  hope: "希望",
  unity: "团结",
  tradition: "传统",
  famine: "饥荒",
  ration: "配给",
  protest: "民怨",
  riot: "暴动",
  corruption: "腐败",
  reform: "改革",
  war: "战争",
  military: "军备",
  migration: "迁徙",
  underground: "地下",
  industry: "工业",
  strike: "停工",
  science: "求知",
  discovery: "发现",
  anomaly: "异常",
  mystery: "星海低语",
  cult: "教派",
  prophet: "预言",
  archive: "档案",
  signal: "信号",
  space: "航天",
  colony: "殖民",
  engine: "发动机",
  gene: "基因",
  ai: "演算",
  order: "秩序",
  luck: "侥幸",
  ruin: "废墟",
  harvest: "丰收",
};

/** 选项构造辅助：让内容表保持紧凑、字段齐全。 */
function ch(
  id: string,
  label: string,
  description: string,
  outcome: string,
  effects: EventEffects,
  extra: { risk?: string; requirements?: EventRequirement; politicsBuff?: PoliticsBuffSeed } = {},
): EventChoiceDef {
  return { id, label, description, outcome, effects, ...extra };
}

/** 后续事件构造辅助。 */
function fu(
  eventId: string,
  weight = 2,
  delayTurns = 2,
  requirements?: EventRequirement,
): EventFollowUpDef {
  return { eventId, weight, delayTurns, requirements };
}

/** 事件总表（分批写入，顺序即为内容编排顺序）。 */
export const EVENT_DEFS: GameEventDef[] = [
  // 政治事件（独立触发，不进入随机池；见 politics-events.ts）
  ...POLITICS_EVENT_DEFS,
  // ── 环境 ──────────────────────────────────────────────────────────
  {
    id: "env_red_dawn",
    title: "赤色黎明",
    subtitle: "三曜同升",
    category: "environment",
    illustration: "events/env_red_dawn.jpg",
    short: "三颗太阳同时越过地平线，白昼被烧成一片赤红。",
    body:
      "三颗太阳在同一道晨昏线上排成一线。气温在两个时辰内攀升到四十度，河面的水汽被蒸成一面白幕，牲畜开始倒毙。长老敲响铜钟，命令所有人躲进岩缝与地窖；也有人跪在灼热的石头上，说这是三曜第一次同时注视人间。观星者记下三颗恒星的角度，却发现其中一颗昨夜偏了半度。比起高温，这个消息更令人不安：天空也许不是被安排的，而是正在失控。",
    flavor: "「我们以为是神在俯视，后来才明白，是三颗太阳在彼此凝视。」——第一代观星者的刻木",
    eraMin: 1,
    eraMax: 6,
    weight: 16,
    tags: ["heat", "storm", "fear"],
    repeatable: true,
    cooldownTurns: 14,
    choices: [
      ch("shelter", "躲进地窖", "放弃地面的一切，等三曜落山", "高温退去时，储备的粮食已经霉变；但活着的人一个都没少。", {
        resources: { food: -150 },
        stability: 4,
        influence: { heat: 1.6 },
      }, { risk: "会错过抢收窗口" }),
      ch("harvest", "抢收作物", "赶在田地被烤焦前把能救的都收回来", "一半田地被烤成焦土，另一半被抢了回来。有人中暑死去，但粮仓没有空。", {
        resources: { food: 220 },
        populationPct: -0.02,
        stability: -3,
        influence: { harvest: 1.4, heat: 1.2 },
      }, {
        risk: "高温下劳作会死人；焦土多年长不出庄稼",
        /* v1.9.4：拿眼前的口粮，换未来十几年的地力。 */
        politicsBuff: {
          id: "scorched_soil",
          label: "土地龟裂",
          tone: "loss",
          years: 18,
          effects: { construction: 0.92, stability: -0.1 },
        },
      }),
      ch("observe", "登台观测", "让观星者冒着灼伤记录日冕", "羊皮纸上留下三颗太阳的轨迹。灼伤的观测者说，他看清了某种周期。", {
        science: 350,
        populationPct: -0.008,
        stability: 1,
        influence: { science: 1.4 },
      }, { risk: "观测者会被灼伤", requirements: { techs: ["astro_basic"] } }),
    ],
    followUps: [fu("env_dust_storm", 3, 2), fu("haz_solar_flare", 2, 1)],
  },
  {
    id: "env_long_night",
    title: "长夜",
    subtitle: "第十一昼夜",
    category: "environment",
    illustration: "events/env_long_night.jpg",
    short: "太阳落下后就再也没有升起，黑暗已经持续了十一个昼夜。",
    body:
      "太阳落下以后，天空再没有亮起来。第十一昼夜，最后一批火把熄灭，田里的青苗在地平线下方冻成透明的壳。人们开始在黑暗中辨认彼此的声音，孩子学会了用敲击传递位置。有人主张向南迁徙，有人说只要再生一堆火就还能等到黎明。长老把最后一斗种子分成三份：一份留给明年，一份喂给今夜的守夜人，一份撒在通往温泉的路上。",
    flavor: "「黑暗不是最可怕的，最可怕的是我们开始习惯它。」——守夜人木牌上的刻字",
    eraMin: 1,
    eraMax: 6,
    weight: 15,
    tags: ["dark", "cold", "fear"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("lighthouse", "燃起长明灯", "把最后的油脂和柴薪堆上灯塔", "灯火在黑暗里烧了九夜。光没有引来太阳，却让所有人知道彼此还在。", {
        resources: { minerals: -120, food: -100 },
        stability: 6,
        influence: { dark: 1.5, hope: 1.2 },
      }, { risk: "会烧光储备" }),
      ch("migrate", "向南迁徙", "放弃田地，往有地热的地方走", "队伍在第七夜到达温泉，冻死的人被留在雪里，活着的人在热气中重新学会呼吸。", {
        populationPct: -0.015,
        resources: { water: 120 },
        stability: 2,
        influence: { migration: 1.4, cold: 1.2 },
      }, { risk: "路途漫长" }),
      ch("endure", "等待黎明", "相信太阳只是暂时沉没", "第十三个夜晚，地平线终于透出一线灰白。没有人说得清这算不算侥幸。", {
        resources: { food: -80 },
        stability: -2,
        influence: { dark: 1.2, luck: 1.3 },
      }),
    ],
    followUps: [fu("haz_cold_wave", 4, 2), fu("soc_underground_city", 2, 3)],
  },
  {
    id: "env_ice_river",
    title: "冰河倒灌",
    subtitle: "上游的裂响",
    category: "environment",
    illustration: "events/env_ice_river.jpg",
    short: "上游冰川在夜里裂开，整条河被推上河岸，冰墙长到三人高。",
    body:
      "上游的冰川在夜里裂开，整条河被推上河岸，冰墙在一夜之间长到三人高。水井相继冻结，取水的人必须凿开半尺厚的冰层。牧人赶着牲畜向低处走，却在河道拐弯处发现一队被冰封住的旅人，保持着相互搀扶的姿势。长老说这是河神在收回它的恩赐；观星者只说，我们的冬天可能会很长。",
    flavor: "「河水记得它走过的每一条路，所以它总会回来。」——修渠人的谚语",
    eraMin: 1,
    eraMax: 3,
    weight: 12,
    tags: ["cold", "flood", "fear"],
    repeatable: true,
    cooldownTurns: 14,
    choices: [
      ch("break_ice", "凿冰取水", "组织人手在河面凿出取水孔", "冰层下涌出的水救活了牲畜，也有三个人滑进冰缝再没上来。", {
        resources: { water: 180 },
        populationPct: -0.01,
        stability: 2,
        influence: { cold: 1.3 },
      }, { risk: "冰面随时会裂" }),
      ch("upland", "迁村高地", "整村搬到有泉眼的高地", "新址风大，但泉眼终年不冻。老屋被留在冰里，像一排沉默的墓碑。", {
        resources: { minerals: -100 },
        stability: 3,
        influence: { migration: 1.3, cold: 1.2 },
      }),
      ch("ritual", "举行祭河", "按旧俗向河神献祭", "冰没有退，但人心安定了。祭司说河神收下了礼物，只是没有说明归期。", {
        populationPct: -0.01,
        stability: 4,
        influence: { cult: 1.3, tradition: 1.2 },
      }, { risk: "祭品来自本已不足的存粮" }),
    ],
    followUps: [fu("haz_flood", 3, 2), fu("haz_cold_wave", 2, 2), fu("ind_rail_line", 1, 4)],
  },

  // ── 社会 ──────────────────────────────────────────────────────────
  {
    id: "soc_harvest_feast",
    title: "丰收祭",
    subtitle: "满仓的年份",
    category: "society",
    illustration: "events/soc_harvest_feast.jpg",
    short: "连续两个稳定季风之后，粮仓第一次装满了。",
    body:
      "连续两个稳定季风之后，粮仓第一次装满了。人们在广场上支起长桌，把最好的谷物摆上祭台，感谢三颗太阳暂时愿意轮流升起。孩子们用麦秆编出太阳的形状，老人则悄悄把一份口粮藏进地窖。庆典要到第三天才结束，而议事棚里的长者已经开始争论：这些粮食该分给所有人，还是留着，等下一个不知道什么时候到来的乱纪元。",
    flavor: "「丰收不是天赐，是三颗太阳打了个盹。」——农人笑着说的话",
    eraMin: 1,
    eraMax: 3,
    weight: 14,
    tags: ["harvest", "hope", "unity"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("share", "开仓共享", "把粮食分给所有人，包括没有劳力的老人与孩子", "广场上的长桌摆了三天。粮仓见底时，没有人后悔。", {
        resources: { food: -180 },
        stability: 8,
        influence: { unity: 1.5, hope: 1.3 },
      }),
      ch("store", "留种过冬", "把大半收成封进地窖，只留庆典的份例", "庆典很短，地窖很满。孩子们记住了那天的麦芽糖，也记住了长者脸上的歉意。", {
        resources: { food: 160 },
        stability: -2,
        influence: { harvest: 1.4, famine: 1.2 },
      }),
      ch("brew", "酿酒祭神", "用新粮酿一批酒，献给三位太阳", "酒香飘了半座城，祭台前的歌声直到后半夜。有人说这是多年来第一次觉得活着是件好事。", {
        resources: { food: -120 },
        stability: 4,
        capital: 4,
        influence: { tradition: 1.3, hope: 1.2 },
      }),
    ],
    followUps: [fu("soc_birth_boom", 4, 3), fu("pol_hero_statue", 2, 2)],
  },
  {
    id: "soc_famine_rumor",
    title: "饥荒谣言",
    subtitle: "集市上的低语",
    category: "society",
    illustration: "events/soc_famine_rumor.jpg",
    short: "北边山谷传来粮仓见底的消息，集市粮价一夜翻了三倍。",
    body:
      "北边的山谷传来消息，说那边的粮仓已经见底，人们开始煮皮带和树皮。消息传到城邦时，集市上的粮价一夜翻了三倍。有人在墙上涂画饿死者的名字，有人连夜拖家带口往南走。粮仓管理员坚称储备充足，可他拒绝打开仓门让人看一眼。稳定度像沙漏里的沙，一点点往下漏。",
    flavor: "「谣言跑得比粮车快，饥饿跑得比谣言还快。」——集市上的老话",
    eraMin: 1,
    eraMax: 4,
    weight: 13,
    tags: ["famine", "fear", "protest"],
    repeatable: true,
    cooldownTurns: 18,
    choices: [
      ch("open", "开仓平粜", "按平价把储备粮卖给饥民", "集市上的粮价回落了一半，排队的人从城东排到城西。粮仓管理员开始整夜睡不着。", {
        resources: { food: -200 },
        stability: 5,
        influence: { famine: 1.5, unity: 1.2 },
      }),
      ch("seal", "封锁消息", "禁止谈论粮价，派守卫守住集市", "集市安静了，但每个人都在家里磨刀。夜里巡逻的守卫听见墙内有孩子在数米粒。", {
        stability: -5,
        capital: -4,
        influence: { protest: 1.7, fear: 1.4 },
      }, {
        risk: "民怨会累积，市场会长期萎缩",
        politicsBuff: {
          id: "market_curfew",
          label: "市场戒严",
          tone: "loss",
          years: 20,
          effects: { construction: 0.93, stability: -0.2 },
        },
      }),
      ch("audit", "彻查粮仓", "清点每一斗粮，揪出囤积者", "查出三名管理员私藏了十二车粮。粮食被重新分配，但人们对制度的信任像被虫蛀过的木头。", {
        capital: -3,
        stability: 2,
        flags: ["granary_audit"],
        influence: { reform: 1.3, order: 1.2 },
      }),
    ],
    followUps: [fu("pol_ration_debate", 4, 2), fu("soc_migrant_wave", 3, 2), fu("haz_plague", 2, 3)],
  },
  {
    id: "soc_dehydrated_cult",
    title: "脱水教派",
    subtitle: "交出身体里的水",
    category: "society",
    illustration: "events/soc_dehydrated_cult.jpg",
    short: "一群人宣称肉体是暂时的，只要脱水就能在下一个恒纪元醒来。",
    body:
      "一群人开始在广场上宣讲：肉体是暂时的，只需把身体里的水交还给大地，灵魂就能在下一个恒纪元里重新醒来。他们已经连续七日不饮不食，皮肤干裂得像旧羊皮，眼神却亮得吓人。围观的人越来越多，有人偷偷递水，也有人跪下来请求被接纳。议事棚里的长者第一次发现，比起饥饿，绝望更容易传染。",
    flavor: "「他们不是不怕死，他们只是不再相信活着有什么不同。」——长者议事录",
    eraMin: 1,
    eraMax: 3,
    weight: 11,
    tags: ["cult", "mystery", "fear"],
    repeatable: false,
    choices: [
      ch("allow", "允许布道", "让他们在广场宣讲，只要不阻拦取水", "广场上每天都有新的信徒。取水的队伍里开始有人拒绝饮水，只肯舔一口湿石。", {
        stability: -4,
        populationPct: -0.006,
        flags: ["dehydrated_cult_allowed"],
        influence: { cult: 1.8, prophet: 1.3 },
      }),
      ch("disperse", "驱散集会", "派守卫清理广场，把信徒送回各家", "广场空了，但每个被送回去的人都在夜里起来，把家人一个一个叫醒。", {
        stability: 2,
        populationPct: -0.003,
        influence: { cult: 1.4, fear: 1.2 },
      }),
      ch("debate", "请长者辩论", "让村中长者与教派首领公开对谈", "辩论从日出持续到日落。教派首领最后说：你们连自己为什么活着都答不上来。人群沉默了很久。", {
        science: 150,
        stability: 1,
        capital: -2,
        influence: { mystery: 1.3, science: 1.2 },
      }, { requirements: { minEra: 2 } }),
    ],
    followUps: [fu("mys_prophet", 5, 2), fu("mys_three_body_dream", 2, 4), fu("pol_hero_statue", 2, 3)],
  },

  // ── 政治 ──────────────────────────────────────────────────────────
  {
    id: "pol_ration_debate",
    title: "配给辩论",
    subtitle: "议事棚的长夜",
    category: "politics",
    illustration: "events/pol_ration_debate.jpg",
    short: "粮仓只够再撑六个回合，议事棚里三种声音争执了一夜。",
    body:
      "粮仓的存粮只够再撑六个回合。议事棚里，行政官要求立刻定量配给，农业派代表主张开垦新的坡地，工业派则说只要保住矿场和工匠，粮食可以用金属去换。三种声音在棚顶下撞了整整一夜，谁也没有让步。天亮时，书记员在羊皮纸末尾添了一句：如果再拖下去，决定我们命运的将不再是谁有理，而是谁的粮袋先空。",
    flavor: "「议事棚的屋顶是圆的，因为没有人愿意坐在角落。」——城邦旧谚",
    eraMin: 2,
    eraMax: 4,
    weight: 13,
    tags: ["ration", "protest", "famine"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("ration", "定量配给", "按人头下发口粮券，取消自由买卖", "没有人再饿死在街上，但也没有人再笑。配给站前的队伍成了新的广场。", {
        resources: { food: 150 },
        stability: -3,
        capital: 6,
        influence: { ration: 1.5, protest: 1.3 },
      }),
      ch("reclaim", "垦荒增产", "把冬季修渠的人手改派去开垦坡地", "第一年收成勉强够用，第二年坡地被雨水冲垮了一半。至少人们曾经相信过办法。", {
        resources: { food: 180, minerals: -100 },
        populationPct: -0.008,
        stability: 1,
        influence: { hope: 1.2, harvest: 1.2 },
      }, { requirements: { minEra: 2 } }),
      ch("laissez", "维持旧制", "什么也不改，等市场自己恢复", "粮价继续上涨。议事棚的窗户被人用石头砸碎了一个，没人去修。", {
        resources: { food: -180 },
        stability: -3,
        influence: { famine: 1.4, protest: 1.4 },
      }),
    ],
    followUps: [fu("pol_senate_deadlock", 3, 2), fu("soc_migrant_wave", 3, 2), fu("soc_dehydrated_cult", 1, 3)],
  },
  {
    id: "pol_scholar_appeal",
    title: "学者请愿",
    subtitle: "观星台前的三个时辰",
    category: "politics",
    illustration: "events/pol_scholar_appeal.jpg",
    short: "三名观星者跪求把修城墙的钱挪去建观星台。",
    body:
      "三名观星者跪在议事棚外，请求把冬季修缮城墙的预算挪去建造一座更高的观星台。他们说，三颗太阳的轨迹里藏着下一次乱纪元的日期。行政官把羊皮纸推回去：城墙能挡住狼群，星图挡不住。学者们在台阶上坐到天黑，直到有人给他们送去一碗热汤。第二天清晨，那张星图出现在集市最显眼的位置，旁边围满了从未抬头看过星星的人。",
    flavor: "「问星星要答案的人，总是要不到吃饭的钱。」——行政官私下的话",
    eraMin: 1,
    eraMax: 3,
    weight: 12,
    tags: ["science", "protest", "reform"],
    repeatable: false,
    choices: [
      ch("fund", "拨款建台", "挪用修城墙的预算建观星台", "观星台在冬天立了起来。石匠们一边抱怨一边把最后一块石头砌严；城墙的缺口要到明年再补。", {
        resources: { minerals: -180 },
        science: 300,
        capital: -4,
        stability: 2,
        influence: { science: 1.5 },
      }),
      ch("reject", "驳回请愿", "告诉学者，活下去比看星星更要紧", "学者们退回塔顶。第二年的城墙修得很牢，星图却再没有更新过。", {
        stability: 3,
        science: -150,
        influence: { tradition: 1.3 },
      }),
      ch("compromise", "折中立项", "给学者一小笔钱，让他们自己想办法", "学者们用废石料搭了一座矮台。不够高，但足够看见一颗星偏离了应有位置。", {
        science: 140,
        capital: -2,
        stability: -1,
        influence: { science: 1.2, anomaly: 1.2 },
      }),
    ],
    followUps: [fu("pol_senate_deadlock", 3, 2), fu("sci_breakthrough_flux", 3, 3), fu("soc_school_wars", 3, 2)],
  },
  {
    id: "pol_hero_statue",
    title: "英雄雕像",
    subtitle: "广场两侧的地基",
    category: "politics",
    illustration: "events/pol_hero_statue.jpg",
    short: "第一位在长夜里点亮灯塔的观星者死了，该由谁被记住？",
    body:
      "第一位在长夜里点燃灯塔的观星者死了。人们提议为他立像，让后代记得是谁在黑暗中举着火。也有人反对：真正的英雄是那些在饥荒里把最后一口粮让给孩子的人，是修渠的工匠，是接生的老妇。争论从议事棚蔓延到集市，最后变成两拨人各自捐钱、各自雕石。两块地基在广场两侧同时开工，像一场无声的较量。",
    flavor: "「石头不会记得谁更有理，只会记得谁先立起来。」——石匠的玩笑",
    eraMin: 1,
    eraMax: 3,
    weight: 10,
    tags: ["unity", "tradition", "protest"],
    repeatable: false,
    choices: [
      ch("astronomer", "为观星者立像", "纪念那个在长夜里点亮灯塔的人", "石像面朝北方，手里举着一盏永远不会熄灭的刻灯。夜里路过的人会停下来站一会儿。", {
        resources: { minerals: -140 },
        stability: 5,
        influence: { unity: 1.4, science: 1.2 },
      }),
      ch("farmer", "为农人立像", "纪念在饥荒里让出最后一口粮的人", "石像没有面孔，只刻着一只递出碗的手。孩子们爬上去坐着，大人也不赶他们。", {
        resources: { food: -100, minerals: -90 },
        stability: 4,
        influence: { hope: 1.5, harvest: 1.2 },
      }),
      ch("canal", "不立石像", "把石材留给水渠，把名字记在账上", "没有石像，但水渠提前一个季度通了水。有些名字被刻在渠边的石头上，过路的人偶尔会读。", {
        resources: { minerals: 120 },
        stability: -2,
        capital: 3,
        influence: { reform: 1.3, protest: 1.2 },
      }),
    ],
    followUps: [fu("soc_harvest_feast", 3, 2), fu("pol_succession_quarrel", 2, 3), fu("soc_school_wars", 2, 3)],
  },

  // ── 科学 ──────────────────────────────────────────────────────────
  {
    id: "sci_star_anomaly",
    title: "异常星光",
    subtitle: "第十一夜的亮点",
    category: "science",
    illustration: "events/sci_star_anomaly.jpg",
    short: "一个不在任何恒星轨迹上的亮点，每隔十一夜出现一次。",
    body:
      "观星者在记录里发现一个不该存在的亮点：它不在任何已知恒星的轨迹上，每隔十一夜出现一次，位置分毫不差。有人说是三体引力透镜中的影子，有人说是另一位观测者。议会要求解释，而观测者只知道一件事——它出现的那一夜，所有牲畜都朝着同一个方向站立。没有人敢把这个消息告诉正在田里干活的普通人。",
    flavor: "「天空里最可怕的不是黑，是黑里多出一样东西。」——夜巡记录",
    eraMin: 1,
    eraMax: 3,
    weight: 12,
    tags: ["anomaly", "science", "mystery"],
    repeatable: true,
    cooldownTurns: 18,
    choices: [
      ch("observe", "组织夜间观测", "调集所有目力好的人轮班守夜", "亮点再次出现时，七个人同时指着同一片天空。他们记下的位置分毫不差，却没人能解释。", {
        science: 280,
        populationPct: -0.004,
        influence: { anomaly: 1.6, science: 1.3 },
      }),
      ch("seal", "秘而不宣", "把记录锁进议事棚，不许外传", "消息没有传开，但守夜的人开始失眠。有人辞去观测的差事，说星在夜里看回来。", {
        stability: 2,
        flags: ["star_anomaly_kept"],
        influence: { mystery: 1.4 },
      }),
      ch("publish", "公开示众", "在集市公布星图，让所有人自己判断", "集市上挤满了抬头的人。有人当场跪下，有人开始计算下一次出现的日期。恐惧与好奇一起蔓延。", {
        stability: -3,
        capital: 4,
        influence: { fear: 1.4, anomaly: 1.2 },
      }),
    ],
    followUps: [fu("sci_mad_astronomer", 5, 2), fu("mys_listening_stars", 3, 2), fu("sci_breakthrough_flux", 2, 3)],
  },
  {
    id: "sci_mad_astronomer",
    title: "疯狂观测者",
    subtitle: "塔顶的第四种力量",
    category: "science",
    illustration: "events/sci_mad_astronomer.jpg",
    short: "那位三年没下塔的观测者，说三颗太阳之间还有第四种力量。",
    body:
      "那位观测者已经三年没有离开塔顶。他在墙上刻满了彼此嵌套的轨道，说三颗太阳之间还存在第四种力量，只是我们一直没有测量它的工具。人们开始叫他疯子，因为他会在半夜跑到广场上大喊某颗星的位置将要改变，而第二天它真的改变了。现在他要求一整个冬季的口粮和六名助手，去验证一个谁都不愿意相信的假设。",
    flavor: "「疯子是提前看见的人，只是我们还没来得及害怕。」——学园札记",
    eraMin: 2,
    eraMax: 4,
    weight: 11,
    tags: ["anomaly", "science", "mystery"],
    repeatable: false,
    choices: [
      ch("fund", "资助他的研究", "给他一整个冬季的口粮与六名助手", "塔顶的灯火再没熄灭过。开春时他交出一组数据，说第四种力量可能藏在三颗太阳的夹角里。", {
        science: 250,
        capital: -3,
        stability: -2,
        influence: { anomaly: 1.5, science: 1.2 },
      }),
      ch("isolate", "将他隔离", "把他安置到远离人群的疗养棚", "他不再在广场上大喊了。有个送饭的孩子说，他每天用炭在墙上写字，字迹一直排到了房梁。", {
        stability: 3,
        science: -100,
        influence: { mystery: 1.3, fear: 1.2 },
      }),
      ch("hearing", "让议会听预言", "召集议事棚，听他把话说完", "他讲了整整两个时辰。散会时没有人能反驳，也没有人愿意相信。长老们只颁布了一道命令：继续观测。", {
        stability: -2,
        capital: 5,
        science: 120,
        influence: { prophet: 1.6 },
      }, { requirements: { minEra: 2 } }),
    ],
    followUps: [fu("mys_prophet", 4, 1), fu("sci_calculator_cult", 3, 3), fu("mys_time_loop", 1, 4)],
  },
  {
    id: "sci_lost_archives",
    title: "失落观测记录",
    subtitle: "被刮掉的几页",
    category: "science",
    illustration: "events/sci_lost_archives.jpg",
    short: "地窖里翻出三百年前的星图，最关键的几页被人刻意刮掉。",
    body:
      "地窖深处，有人翻出了一批被水浸泡过的羊皮卷。那是三百年前最后一批观测者留下的记录，比现在任何星图都更完整。奇怪的是，最关键的几页被人用刀刮掉了，刮痕整齐得像是有意为之。抄写员说，他认得那种笔迹——和现在观星台上用的记录格式一模一样。一个被反复书写的文明，也许并不只有一次机会仰望这三颗太阳。",
    flavor: "「我们不是第一批观星的人，但希望不是最后一批。」——残卷末页",
    eraMin: 1,
    eraMax: 3,
    weight: 10,
    tags: ["archive", "science", "mystery"],
    repeatable: false,
    choices: [
      ch("copy", "组织抄录", "调集识字的人手，把残卷一页页誊清", "抄录持续了整个雨季。誊本最后一页夹着一句话：三颗太阳也曾有过第四位同伴。", {
        science: 220,
        resources: { minerals: -80 },
        flags: ["archives_restored"],
        influence: { archive: 1.6, science: 1.2 },
      }),
      ch("seal", "封存密室", "原样封回去，等合适的时机再打开", "密室的门重新砌死。守门人每晚都要绕地窖走一圈，仿佛里面关着什么还会呼吸的东西。", {
        stability: 1,
        influence: { mystery: 1.5, fear: 1.2 },
      }),
      ch("burn", "焚毁旧档", "烧掉无法解释的东西，让文明轻装前行", "羊皮卷在火里蜷成黑色。灰烬被风吹散那天，所有识字的人都被叫去重新学习现在的星图。", {
        stability: 3,
        science: -150,
        influence: { tradition: 1.4, order: 1.2 },
      }, {
        risk: "知识出现断层，多年内研究变慢",
        politicsBuff: {
          id: "burnt_archives",
          label: "知识断层",
          tone: "loss",
          years: 25,
          effects: { research: 0.92 },
        },
      }),
    ],
    followUps: [fu("sci_calculator_cult", 4, 2), fu("mys_impossible_ruin", 2, 3), fu("sci_breakthrough_flux", 3, 2)],
  },

  // ── 工业 ──────────────────────────────────────────────────────────
  {
    id: "ind_mine_collapse",
    title: "矿难",
    subtitle: "地下三百尺",
    category: "industry",
    illustration: "events/ind_mine_collapse.jpg",
    short: "矿道在换班时分塌了，十三个人被困在竖井另一侧。",
    body:
      "地下三百尺的矿道在换班时分塌了。十三个人被困在竖井另一侧，敲击声隔着矿壁断断续续传上来。矿主说继续挖下去可能引发第二次塌方，行政官要求封锁消息，矿工们已经聚集在井口，手里握着镐头。夜风把他们的火把吹得猎猎作响，没有人知道黎明前这片矿场会先救出人，还是先流出血。",
    flavor: "「我们挖的是矿，埋的是人，账本上却只写着产量。」——矿工的歌谣",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["industry", "fear", "protest"],
    repeatable: false,
    choices: [
      ch("rescue", "全力救援", "连夜从侧面开掘救生通道", "第十四个时辰，最后一个人被拖出矿道。他手里还攥着半块留给同伴的干粮。", {
        resources: { minerals: -120 },
        populationPct: -0.01,
        stability: 5,
        influence: { unity: 1.4, industry: 1.2 },
      }),
      ch("seal", "封锁矿井", "封死井口，把人力调去别的矿场", "矿场在第三天恢复了产量。井口插着十三根木桩，风穿过它们时会发出低低的呜咽。", {
        resources: { minerals: 160 },
        stability: -5,
        influence: { protest: 1.5, industry: 1.3 },
      }, {
        risk: "民怨会累积，矿工长期怠工",
        politicsBuff: {
          id: "mine_fear",
          label: "矿井恐惧",
          tone: "loss",
          years: 18,
          effects: { construction: 0.92, stability: -0.2 },
        },
      }),
      ch("account", "追责矿主", "查办违规开采，把赔偿分给矿工家庭", "矿主被逐出城邦。赔偿金分到每户时，家属们没有道谢，只是把铜板一枚枚摆在死者名字前。", {
        capital: -4,
        stability: 3,
        resources: { minerals: -60 },
        influence: { reform: 1.4, protest: 1.2 },
      }),
    ],
    followUps: [fu("ind_factory_strike", 4, 2), fu("pol_scholar_appeal", 2, 2), fu("haz_quake", 2, 3)],
  },
  {
    id: "ind_rail_line",
    title: "机道贯通",
    subtitle: "第一列矿车",
    category: "industry",
    illustration: "events/ind_rail_line.jpg",
    short: "连接矿场与粮仓的机道贯通，流民开始沿铁轨聚集。",
    body:
      "连接矿场与粮仓的机道终于贯通。第一列矿车用三天走完了过去要走一个月的路，车夫在终点摔碎了随身带了十年的旧皮囊。沿线的小村庄第一次见到成车的盐和铁，流民开始在车站附近搭起窝棚。工程师说这条线还能再接一条支线；长老们则担心，路一旦通了，人心也会被带走就再也回不来。",
    flavor: "「铁轨不会说话，但它走到哪里，哪里就再也回不到从前。」——工程师日志",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["industry", "hope", "migration"],
    repeatable: false,
    choices: [
      ch("full", "全线通车", "让矿车和粮车共用一条机道", "第一车粮食运到矿场那天，矿工们把安全帽抛上了天。粮仓与矿场之间，从此多了一条会喘气的铁线。", {
        resources: { minerals: -150, food: 100 },
        stability: 5,
        influence: { industry: 1.4, hope: 1.2 },
      }),
      ch("freight", "只运矿石", "优先保矿场产量，客运暂缓", "矿石产量翻了一倍，流民沿着铁轨走来，却被挡在车站外。铁轨两侧渐渐住满了人。", {
        resources: { minerals: 120 },
        stability: -2,
        influence: { industry: 1.5, migration: 1.3 },
      }),
      ch("settle", "邀请流民定居", "在沿线开辟新的定居点", "车站旁搭起了第一批窝棚。孩子们学着扳道岔，老人们把带来的种子撒在新翻的土里。", {
        populationPct: 0.02,
        resources: { food: -120 },
        stability: 1,
        influence: { migration: 1.5, unity: 1.2 },
      }),
    ],
    followUps: [fu("soc_harvest_feast", 3, 2), fu("ind_scrap_windfall", 3, 2), fu("soc_migrant_wave", 2, 3)],
  },

  // ── 航天 ──────────────────────────────────────────────────────────
  {
    id: "spc_generation_ship",
    title: "世代飞船提案",
    subtitle: "十二光年外的行星",
    category: "space",
    illustration: "events/spc_generation_ship.jpg",
    short: "工程师提交三百页方案：造一艘飞船，让下一代出生在星海里。",
    body:
      "工程师提交了一份三百页的方案：用一代人的时间造出可承载三千人的世代飞船，飞向十二光年外那颗刚被确认的行星。方案最后一行写着，船上的人将在抵达前全部老死，他们的孩子会出生在星海里。议事棚里没有人立刻说话。有人想到母星正在变冷，有人想到飞船升空那天，几乎等于承认我们已经放弃了这里。",
    flavor: "「我们不为自己造船，我们为尚未出生的人造。」——方案扉页",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["space", "hope", "fear"],
    repeatable: false,
    choices: [
      ch("build", "启动建造", "调集全部工业产能，开始建造船体", "第一块龙骨在沙漠里立起来时，全城的人都来看了。有人说那是希望，有人说那是墓碑。", {
        resources: { metals: -140, minerals: -180 },
        capital: -6,
        stability: 2,
        flags: ["generation_ship_started"],
        influence: { space: 1.6, hope: 1.3 },
      }, { risk: "抽走全部重工业产能", requirements: { minEra: 5 } }),
      ch("reject", "否决提案", "把资源留给母星，不把人送进虚空", "提案被压进档案柜最底层。工程师们没有抗议，只是把方案抄了一份，藏在各自家里。", {
        stability: 3,
        capital: 4,
        influence: { tradition: 1.4 },
      }),
      ch("prototype", "先造实验舱", "缩小规模，验证生命维持系统", "实验舱在地表运行了两年。里面的六个人说，最难熬的不是孤独，是透过舷窗看见母星就在脚下。", {
        resources: { metals: -80 },
        science: 260,
        capital: -2,
        influence: { science: 1.2, space: 1.2 },
      }),
    ],
    followUps: [fu("spc_engine_rumor", 4, 2), fu("spc_colony_signal", 2, 3), fu("pol_city_referendum", 2, 2)],
  },
  {
    id: "spc_deep_probe",
    title: "深空探测器",
    subtitle: "尘埃的背面",
    category: "space",
    illustration: "events/spc_deep_probe.jpg",
    short: "探测器传回一段干净的信号，频率稳定得不像自然现象。",
    body:
      "深空探测器在第三年传回一段干净的信号。它来自母星系统边缘的一团尘埃，频率稳定得不像自然现象。工程师们为此争论了三个月：是仪器的自激噪声，还是某种我们尚未理解的东西在回应。最终，探测器被要求改变航向，飞向那团尘埃的背面。指挥室里一位老观测者说，我们可能正在转头看向一面镜子。",
    flavor: "「宇宙的沉默，也许只是我们还没学会分辨其中的句子。」——深空计划备忘",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["space", "signal", "discovery"],
    repeatable: false,
    choices: [
      ch("reorient", "改变航向", "让探测器飞向尘埃背面", "指令发出的第三年，信号出现了延迟。延迟在缓慢增加，像有什么东西正在拉扯航线。", {
        resources: { metals: -100, energy: -120 },
        science: 300,
        influence: { signal: 1.6, discovery: 1.3 },
      }),
      ch("sample", "原地采样", "留在尘埃边缘，反复采集数据", "三年里收到九组几乎相同的数据。第九组比第一组多了一个极小的尾巴。有人说那是噪声，有人开始重新计算。", {
        science: 200,
        capital: -2,
        influence: { science: 1.3 },
      }),
      ch("recall", "暂缓计划", "回收探测器，等待更好的时机", "探测器在归途中烧毁。指挥室里没有人说话，只有遥测屏上一条逐渐变细的线。", {
        stability: 2,
        influence: { tradition: 1.3 },
      }),
    ],
    followUps: [fu("mys_dead_signal", 4, 3), fu("sci_signal_echo", 4, 2), fu("spc_colony_signal", 2, 3)],
  },

  // ── 神秘 ──────────────────────────────────────────────────────────
  {
    id: "mys_listening_stars",
    title: "星语",
    subtitle: "屋顶上的耳朵",
    category: "mystery",
    illustration: "events/mys_listening_stars.jpg",
    short: "孩子们开始做同一个梦：三颗太阳围成一个圆，然后同时熄灭。",
    body:
      "孩子们最先开始做那个梦：三颗太阳从不同方向升起，在头顶围成一个圆，然后同时熄灭。大人们说这是长夜留下的病，可越来越多的成年人也在清晨醒来时描述同样的梦。一位牧人说，他在梦里听见星星在说话，语气像长辈清点羊群。议事棚下令禁止谈论梦境，夜里却总有人爬到屋顶，把耳朵贴向天空。",
    flavor: "「有些梦不是从心里长出来的，是从天上落下来的。」——牧人谚语",
    eraMin: 1,
    eraMax: 3,
    weight: 10,
    tags: ["mystery", "anomaly", "cult"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("record", "记录星语", "把每一次听到的句子都记下来", "记录簿越来越厚。有些句子彼此矛盾，有些则精确得可怕。最后一页写着：你们不是第一个这样做的文明。", {
        science: 180,
        stability: -2,
        influence: { mystery: 1.7, anomaly: 1.3 },
      }),
      ch("silence", "举行静默仪式", "全城停止喧哗一夜，听天空说话", "那一夜，整座城安静得能听见雪落。天亮后没有人说自己听见了什么，但所有人都睡得很好。", {
        stability: 3,
        resources: { food: -80 },
        influence: { cult: 1.4, hope: 1.2 },
      }),
      ch("forbid", "禁止谈论", "把梦和星语列为禁忌", "禁令贴满了墙。可禁令本身也成了一种流传，孩子们在被窝里小声复述那些句子。", {
        stability: 1,
        influence: { mystery: 1.3, fear: 1.2 },
      }),
    ],
    followUps: [fu("mys_prophet", 3, 2), fu("sci_star_anomaly", 3, 2), fu("mys_impossible_ruin", 2, 3)],
  },
  {
    id: "mys_prophet",
    title: "预言者",
    subtitle: "石灰圈里的人",
    category: "mystery",
    illustration: "events/mys_prophet.jpg",
    short: "一个从未离开村子的人，忽然开始说出下一年才该发生的事。",
    body:
      "一个从未离开过村子的人，忽然开始说出下一年才该发生的事：某口井会干、某座桥会断、某个孩子会在冬天出生。起初人们当他是疯子，直到他准确预言了第一次寒潮。现在他坐在广场中央的石灰圈里，不吃不喝，只反复说一句话：天空正在合拢。信徒们把这句话刻满了所有能刻的地方，行政官则派人日夜盯着他。",
    flavor: "「他说的每一句话都成真了，这比说错话更让人害怕。」——议事棚密录",
    eraMin: 1,
    eraMax: 4,
    weight: 11,
    tags: ["prophet", "cult", "fear"],
    repeatable: false,
    choices: [
      ch("feed", "供养预言者", "给他食物和住所，让他继续说", "他被安置在广场边的石屋里。每天都有信徒来听他说话，每句话都被抄下来，装订成薄薄的册子。", {
        resources: { food: -100 },
        capital: -2,
        stability: -1,
        flags: ["prophet_fed"],
        influence: { prophet: 1.8, cult: 1.3 },
      }),
      ch("judge", "审判他", "以扰乱人心的名义公开审判", "审判持续了一个下午。他被判定有罪，却在被带走时笑着说：下一次，你们会自己来找我。", {
        stability: 2,
        populationPct: -0.005,
        influence: { cult: 1.5, fear: 1.3 },
      }),
      ch("use", "让他预言下一场灾难", "把预言当成预警来用", "他沉默了很久，说灾难不在天上，而在你们用来分粮的那杆秤上。议事棚把他的原话记进了会议记录。", {
        science: 100,
        stability: -3,
        capital: 5,
        influence: { prophet: 1.5, reform: 1.2 },
      }),
    ],
    followUps: [fu("mys_three_body_dream", 5, 2), fu("soc_dehydrated_cult", 3, 2), fu("mys_time_loop", 1, 4)],
  },

  // ── 灾害 ──────────────────────────────────────────────────────────
  {
    id: "haz_solar_flare",
    title: "日冕爆发",
    subtitle: "灼白的风暴",
    category: "hazard",
    illustration: "events/haz_solar_flare.jpg",
    short: "三颗太阳同时爆发，灼白的日冕正朝着母星抛来。",
    body:
      "三颗太阳同时爆发。灼白的日冕抛向母星，云层被烧出一个个空洞，曝晒下的岩石发出细小的爆裂声。观星者说这只是开始，真正的粒子风暴会在两昼夜后抵达。人们把所有能遮挡的东西都铺在屋顶上，把水井盖严，把孩子关进地窖。风里有一种干燥的甜味，像金属在燃烧。",
    flavor: "「太阳不需要愤怒，它只要靠近一点就够了。」——观星者笔记",
    eraMin: 1,
    eraMax: 6,
    weight: 15,
    tags: ["radiation", "heat", "storm"],
    repeatable: true,
    cooldownTurns: 12,
    choices: [
      ch("shelter", "庇护所避难", "所有人躲进地窖，盖上湿毯", "粒子风暴掠过地表时，地窖顶一直在响，像有人用砂纸磨石头。三天后，活着的人爬出来，看见天空颜色变了。", {
        resources: { food: -120 },
        populationPct: -0.008,
        stability: 3,
        influence: { radiation: 1.4 },
      }),
      ch("repair", "抢修遮蔽", "赶在风暴抵达前给粮仓和畜棚加盖", "最后一块石板在风暴前一刻盖好。粮仓保住了大半，抢修的人有四个没能及时撤回来。", {
        resources: { minerals: -100, food: 120 },
        populationPct: -0.012,
        stability: 1,
        influence: { storm: 1.4 },
      }, { risk: "抢修者暴露在辐射中" }),
      ch("pray", "露天祈祷", "按旧俗在广场举行献祭", "祈祷声在风里传了很远。风暴如期而至，祭台被烧成焦黑，跪着的人再没有起来。", {
        stability: -4,
        populationPct: -0.02,
        influence: { cult: 1.5, fear: 1.3 },
      }, { risk: "会造成大量伤亡" }),
    ],
    followUps: [fu("env_flux_surge", 4, 1), fu("sci_breakthrough_flux", 2, 2), fu("env_red_dawn", 2, 2)],
  },
  {
    id: "haz_meteor_shower",
    title: "陨石雨",
    subtitle: "金红的裂口",
    category: "hazard",
    illustration: "events/haz_meteor_shower.jpg",
    short: "夜空被撕成许多道金红的裂口，最近的陨坑离粮仓只隔一条河。",
    body:
      "夜空被撕成许多道金红的裂口。陨石落在北边的荒原上，砸出一连串冒着黑烟的坑，最近的一颗离粮仓只隔一条河。人们拖家带口往低处跑，有人却带着锤子往陨坑跑——那里面是漫长时间里从未见过的金属。观星者站在塔顶记录落点，他数到第四十七颗时，手开始发抖：这些石头的方向，不像来自任何已知的星带。",
    flavor: "「天塌下来的时候，总有人想捡一块回家。」——荒原上的说法",
    eraMin: 1,
    eraMax: 6,
    weight: 14,
    tags: ["meteor", "ruin", "fear"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("evacuate", "疏散平原", "把人和牲畜都撤到山脊背后", "陨石砸空了平原，也砸掉了这一季的收成。山脊上的人看着火光，谁也没说话。", {
        populationPct: -0.005,
        resources: { food: -100 },
        stability: 2,
        influence: { meteor: 1.4 },
      }),
      ch("mine", "抢救矿脉", "组织人手把矿场里的矿石运出来", "矿石保住了，矿场塌了一半。有人在废墟上找到了第一块带星纹的陨铁。", {
        resources: { minerals: 150 },
        populationPct: -0.015,
        stability: -2,
        influence: { industry: 1.3, meteor: 1.2 },
      }, { risk: "矿场可能二次坍塌" }),
      ch("collect", "收集陨铁", "派人追着落点捡那些天外来的东西", "捡回来的石头比任何矿石都硬。铁匠试着敲了一块，火星溅出来的颜色让所有人后退了一步。", {
        resources: { minerals: 80 },
        science: 200,
        stability: -1,
        influence: { discovery: 1.4, meteor: 1.2 },
      }),
    ],
    followUps: [fu("sci_breakthrough_flux", 4, 2), fu("mys_impossible_ruin", 2, 2), fu("ind_mine_collapse", 2, 3)],
  },
  // ── 环境（续）────────────────────────────────────────────────────
  {
    id: "env_dust_storm",
    title: "尘暴过境",
    subtitle: "三步之外",
    category: "environment",
    illustration: "events/env_dust_storm.jpg",
    short: "遮天蔽日的尘暴从北荒压来，能见度只剩三步。",
    body:
      "尘暴比预报提前了两天。天空先变成一种脏黄，然后连太阳的形状都看不见了。风裹着沙粒抽打墙面，把玻璃磨成毛玻璃，把晾晒的粮食吹进沟渠。有人用湿布捂住口鼻往粮仓跑，有人躲在屋里数着屋顶的响动。牧人说，这种风过去要刮九天；而观星者更在意另一件事：沙尘落定后，夜空的星位又要重新标定。",
    flavor: "「风沙记不住名字，只记得哪堵墙先倒。」——北荒牧人的话",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["storm", "fear", "industry"],
    repeatable: true,
    cooldownTurns: 14,
    choices: [
      ch("reinforce", "加固粮仓", "把最后一批草席和木板全压在仓顶", "粮仓只漏进两袋沙。加固的人被沙粒磨伤了眼睛，但整个冬天的口粮保住了。", {
        resources: { minerals: -100, food: 100 },
        stability: 2,
        influence: { storm: 1.4, industry: 1.2 },
      }),
      ch("hide", "闭门禁足", "所有人躲进屋内，等风自己停", "九天后风停了，街上的沙堆到窗台高。清点人数时少了一个牧羊人，他的羊群却全在。", {
        stability: -2,
        resources: { food: -80 },
        influence: { storm: 1.3, fear: 1.2 },
      }),
      ch("observe", "追风观测", "派观测者在尘暴中记录风向与气压", "观测者带回一张被沙磨穿的星图，和一句谁也听不懂的描述：沙尘在往一个方向走。", {
        science: 250,
        populationPct: -0.006,
        stability: -1,
        influence: { science: 1.3, anomaly: 1.2 },
      }, { risk: "尘暴中肉眼会被磨伤", requirements: { techs: ["astro_basic"] } }),
    ],
    followUps: [fu("haz_solar_flare", 2, 2), fu("ind_mine_collapse", 2, 2), fu("env_red_dawn", 2, 3)],
  },
  {
    id: "env_flux_surge",
    title: "辐照潮汐",
    subtitle: "畸形的穗",
    category: "environment",
    illustration: "events/env_flux_surge.jpg",
    short: "恒星光度在三个时辰里涨了近一倍，作物长出畸形的穗。",
    body:
      "三颗太阳的辐照在同一夜里叠加，恒星光度在三个时辰里涨了近一倍。第二天清晨，田里的麦穗长出分叉的尖刺，果树的叶子背面泛起一层金属般的蓝光。孩子们觉得新奇，老人却想起祖辈说过的一种病：皮肤会像干裂的河床。观星者说这只是一次潮汐，可谁也不知道下一次叠加会在什么时候、会不会更久。",
    flavor: "「太阳的呼吸，落在我们身上就是风暴。」——学园讲义",
    eraMin: 1,
    eraMax: 6,
    weight: 13,
    tags: ["radiation", "gene", "fear"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("harvest", "抢收变异作物", "先把能吃的收进仓，再派人对付怪苗", "新麦磨出的面发苦，但能填肚子。有人吃完后说，夜里能看见自己手指的边缘在发微光。", {
        resources: { food: 180 },
        populationPct: -0.006,
        influence: { gene: 1.4, radiation: 1.2 },
      }),
      ch("burn", "焚毁所有作物", "把田全烧了，防止病变扩散", "火光烧了三天。饿肚子的人记住了一种新的恐惧：为了活命，可以先让自己绝收。", {
        resources: { food: -220 },
        stability: 3,
        influence: { fear: 1.4, radiation: 1.3 },
      }),
      ch("shield", "设立照射棚", "用旧金属搭出遮光棚，种一批隔离作物", "棚里的苗长得慢，却还保持着原来的样子。学者说，这是文明第一次主动向太阳要一块阴影。", {
        resources: { minerals: -120 },
        science: 260,
        stability: 1,
        influence: { science: 1.5, gene: 1.2 },
      }, { requirements: { minEra: 2 } }),
    ],
    followUps: [fu("haz_radiation_belt", 3, 2), fu("sci_gene_lab_leak", 3, 2), fu("ind_steam_overheat", 2, 2)],
  },
  {
    id: "env_quiet_spring",
    title: "静默的春天",
    subtitle: "不会再有第二个",
    category: "environment",
    illustration: "events/env_quiet_spring.jpg",
    short: "一个没有风、没有尘暴、也没有异常辐照的春天。",
    body:
      "风停了，尘暴季推迟，三颗太阳按部就班地轮换。作物在温顺的光里抽穗，河水按旧历涨落。老人们不敢相信这样的春天，反复检查星位，确认太阳没有在打盹；年轻人则把婚礼排满了整个季节。观星者合上记录簿说：保存好这个春天，它会是我们以后衡量一切苦难的尺子。",
    flavor: "「好年景不值得记，坏年景才需要记住怎么活。」——老农的话，说完自己先笑了",
    eraMin: 1,
    eraMax: 6,
    weight: 12,
    tags: ["hope", "harvest", "unity"],
    repeatable: true,
    cooldownTurns: 20,
    choices: [
      ch("farm", "全民耕作", "把所有能下地的人都赶去田里", "这一年粮仓堆到了顶。人们把多余的种子分给邻村，换回来的是一段不太牢靠的和平。", {
        resources: { food: 220 },
        stability: 4,
        capital: -2,
        influence: { harvest: 1.6, hope: 1.3 },
      }),
      ch("study", "抓紧科研", "把劳力转去学园和工坊，赌下一个乱纪元不会太早", "学园屋顶的灯亮了一整个春天。有人完成了三年来第一张完整星图，有人只是学会了写自己的名字。", {
        science: 400,
        resources: { food: -120 },
        stability: 2,
        influence: { science: 1.5 },
      }),
      ch("rest", "休养生息", "不安排重活，让文明喘口气", "这个春天没有人饿死，也没有人累死。纪年史后来只写了一句话：那年春天的风很轻。", {
        stability: 7,
        populationPct: 0.015,
        influence: { hope: 1.6, unity: 1.2 },
      }),
    ],
    followUps: [fu("soc_harvest_feast", 4, 2), fu("soc_birth_boom", 3, 2), fu("sci_breakthrough_flux", 2, 3)],
  },

  // ── 社会（续）────────────────────────────────────────────────────
  {
    id: "soc_birth_boom",
    title: "婴儿潮",
    subtitle: "产房的长队",
    category: "society",
    illustration: "events/soc_birth_boom.jpg",
    short: "饥荒之后的第五年，产房里第一次排起了长队。",
    body:
      "饥荒之后的第五年，产房里第一次排起了长队。接生婆说，她已经很久没有连续接生过这么多孩子。夜里，整座城都能听见婴儿的哭声，有人说那是文明的心跳，也有人说，多出来的嘴会让下一场饥荒来得更快。议事棚开始讨论要不要扩建粮仓和学堂，而年轻的父母只关心一件事：孩子能不能活到会跑的那天。",
    flavor: "「孩子是唯一能让未来具象化的东西。」——接生婆的账本扉页",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["hope", "harvest", "famine"],
    repeatable: false,
    choices: [
      ch("granary", "扩建粮仓", "先保证下一季的口粮，再谈别的", "粮仓扩了一倍。孩子们在脚手架下学会走路，粮仓管理员第一次觉得自己的工作是在守护未来。", {
        resources: { food: 160, minerals: -120 },
        stability: 4,
        influence: { harvest: 1.3, unity: 1.2 },
      }),
      ch("school", "兴办学堂", "把资源投到识字和算学上", "第一批孩子在新学堂里学会了写自己的名字。先生说得对：嘴要靠粮食养，脑子要靠知识养。", {
        science: 260,
        resources: { food: -140 },
        stability: 2,
        influence: { science: 1.4, hope: 1.2 },
      }),
      ch("limit", "控制生育", "按粮仓余量限制新生儿口粮", "产房安静了下来。十年后，议事棚发现没有足够的孩子接替矿井和农田里的父辈。", {
        resources: { food: 120 },
        stability: -4,
        influence: { protest: 1.4, tradition: 1.2 },
      }, { risk: "会造成人口断层" }),
    ],
    followUps: [fu("pol_ration_debate", 3, 3), fu("ind_rail_line", 2, 3), fu("soc_school_wars", 3, 2)],
  },
  {
    id: "soc_migrant_wave",
    title: "流民潮",
    subtitle: "城门口的三百人",
    category: "society",
    illustration: "events/soc_migrant_wave.jpg",
    short: "第一支流民队伍出现在城门口，身后跟着三百多人和空粮袋。",
    body:
      "第一支流民队伍出现在城门口。他们来自北边的荒村，身后跟着三百多人和空粮袋，孩子被捆在担架后面，老人被放在推车上。守门人说城里没有多余的粮食，流民首领说他们可以干活、可以修渠、可以在城外的荒地上自建棚屋。城墙上的人往下看，看见的不是人群，而是一面镜子：饥荒再走一步，就是自己。",
    flavor: "「城墙隔开的不是敌我，是运气。」——守门人的交接笔记",
    eraMin: 2,
    eraMax: 4,
    weight: 13,
    tags: ["migration", "famine", "protest"],
    repeatable: true,
    cooldownTurns: 14,
    choices: [
      ch("admit", "开门接纳", "放进城，登记劳力，分给荒地", "第一年冬天的粮仓见了底；第二年春耕，城里的粮仓多收了两成。", {
        populationPct: 0.04,
        resources: { food: -160 },
        stability: 2,
        influence: { migration: 1.6, unity: 1.3 },
      }),
      ch("outside", "城外安置", "让他们在城外自建，不进城", "城外形成了一片没有名字的聚居地。它后来成了城里人嘴里的麻烦，也成了新工艺和新歌谣的来源。", {
        populationPct: 0.02,
        resources: { food: -100 },
        stability: -2,
        influence: { migration: 1.4, protest: 1.2 },
      }),
      ch("expel", "驱逐出境", "关闭城门，断绝水源以驱赶", "城门前留下了几具冻僵的尸首。城墙挡住了他们，也挡住了之后所有想投奔这里的人。", {
        stability: -4,
        capital: -3,
        influence: { protest: 1.5, fear: 1.3 },
      }, { risk: "会留下长期恶名" }),
    ],
    followUps: [fu("pol_succession_quarrel", 3, 2), fu("ind_factory_strike", 2, 2), fu("pol_corruption_ring", 2, 3)],
  },
  {
    id: "soc_school_wars",
    title: "学园论战",
    subtitle: "观测还是演算",
    category: "society",
    illustration: "events/soc_school_wars.jpg",
    short: "学园分裂成两派：一派要观测，一派要计算。",
    body:
      "学园里的年轻先生公开质疑老观测者的星图，说用手指丈量天空的时代该结束了。三颗太阳的轨道可以用反推的方式算出来，不必每一夜都爬上塔顶。老观测者把刻木摔在桌上，说计算只能描绘已经发生过的东西。学生们分成两派，在广场上用炭笔写满公式与星位图，连卖汤饼的摊贩都被拉来评理。",
    flavor: "「眼睛看见的是过去，算出来的也可能是过去，区别只在于谁先承认。」——学园门楣",
    eraMin: 2,
    eraMax: 3,
    weight: 11,
    tags: ["science", "tradition", "protest"],
    repeatable: false,
    choices: [
      ch("calculate", "支持演算派", "给算学课加预算，把观测任务减半", "算学派的模型精度超过了老观测者，但他们在第三个冬季发现：模型需要更多数据才能活下来。", {
        science: 300,
        resources: { minerals: -80 },
        stability: -1,
        influence: { ai: 1.4, science: 1.3 },
      }),
      ch("observe", "支持观测派", "继续把人力投在塔顶和星图", "老观测者赢回了讲台。他的学生们在结业那天，把算学派的公式抄进了星图边角。", {
        science: 180,
        stability: 2,
        capital: -2,
        influence: { science: 1.3, tradition: 1.2 },
      }),
      ch("cooperate", "让两派合作", "要求他们共同完成一张新星图", "他们互相看不顺眼，却合力算出了一种从没有人见过的轨道。那张图被裱在议事棚正中央。", {
        science: 350,
        stability: 2,
        capital: -3,
        influence: { unity: 1.3, science: 1.4 },
      }),
    ],
    followUps: [fu("sci_lost_archives", 3, 2), fu("pol_scholar_appeal", 3, 2), fu("sci_calculator_cult", 2, 3)],
  },

  // ── 政治（续）────────────────────────────────────────────────────
  {
    id: "pol_succession_quarrel",
    title: "继承之争",
    subtitle: "两种秩序",
    category: "politics",
    illustration: "events/pol_succession_quarrel.jpg",
    short: "执政长老在秋分去世，留下两个互相仇视的学生。",
    body:
      "执政长老在秋分去世。他留下两个学生：一个擅长修渠，能把荒地变成良田；一个擅长练兵，敢在乱纪元里压住所有反对的声音。支持修渠的人说，文明需要能活下去的秩序；支持练兵的人说，秩序本来就是要有人拿命去压出来的。葬礼还没结束，广场上已经站满了举着不同颜色布条的人。",
    flavor: "「老师只教了我们怎么做事，没教我们怎么分道扬镳。」——学生之一的日记",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["protest", "order", "tradition"],
    repeatable: false,
    choices: [
      ch("canal", "推举修渠者", "把政权交给能填饱肚子的人", "他上任后三年，粮仓和心都稳了下来。代价是边境的匪患多了一倍，他说那用商队和盟约解决。", {
        resources: { food: 160 },
        stability: 4,
        capital: -5,
        influence: { reform: 1.4, order: 1.2 },
      }),
      ch("sword", "推举练兵者", "把政权交给能压住乱局的人", "城邦的秩序变得像铁一样硬。街上没人敢偷东西，也没人敢提不同意见。", {
        stability: 2,
        capital: -3,
        populationPct: -0.005,
        influence: { military: 1.5, fear: 1.4 },
      }),
      ch("share", "实行共治", "让两人各管一半，议会居中裁判", "前两年两人互相掣肘，第三年他们共同修成了一条水渠。历史上很少提及这一页，但它确实发生过。", {
        capital: -4,
        stability: 1,
        science: 100,
        influence: { unity: 1.2, reform: 1.2 },
      }),
    ],
    followUps: [fu("pol_general_ambition", 4, 2), fu("pol_corruption_ring", 2, 2), fu("soc_migrant_wave", 2, 3)],
  },
  {
    id: "pol_general_ambition",
    title: "将军的野心",
    subtitle: "夯土台上的演说",
    category: "politics",
    illustration: "events/pol_general_ambition.jpg",
    short: "边境守军总督在冬夜检阅时，宣布需要更集权的秩序。",
    body:
      "边境守军总督在冬夜检阅军队。他站在夯土台上，说三颗太阳不守规矩，城里的人却还在为配给多少争吵。军队需要更集权的秩序，而秩序需要一个能立刻做决定的人。台下千人齐声应答，声音传回了城里。议事棚连夜开会，有人想起百年前同样的一幕，有人已经在收拾细软。",
    flavor: "「刀把子握久了，就会觉得刀鞘是多余的。」——老议员的批注",
    eraMin: 3,
    eraMax: 6,
    weight: 11,
    tags: ["military", "fear", "protest"],
    repeatable: false,
    choices: [
      ch("grant", "授予紧急权", "暂时把军政大权集中到他手里", "总督用三个月清理了积压的粮仓和贪腐。第四个月，他开始过问本不属于军队的事。", {
        stability: 3,
        capital: -6,
        flags: ["emergency_powers"],
        influence: { military: 1.6, fear: 1.3 },
      }, { risk: "权力可能收不回来" }),
      ch("strip", "削其兵权", "以轮换名义把他调回城邦", "他交出兵符那天笑得很得体。三年后，他的名字出现在了另一支军队的旗上。", {
        populationPct: -0.004,
        capital: -3,
        stability: -2,
        influence: { protest: 1.3, fear: 1.2 },
      }),
      ch("watch", "派学者随军", "把观星者派进军队，监视他的同时教他看天", "学者在军中待了两年，回来时说：那个人确实想救所有人，只是他认为只有一种方式。", {
        science: 180,
        capital: -2,
        stability: 1,
        influence: { science: 1.2, military: 1.2 },
      }),
    ],
    followUps: [fu("pol_senate_deadlock", 4, 2), fu("pol_city_referendum", 2, 2), fu("haz_fire", 1, 3)],
  },
  {
    id: "pol_corruption_ring",
    title: "贪腐环",
    subtitle: "对得上的账",
    category: "politics",
    illustration: "events/pol_corruption_ring.jpg",
    short: "粮仓、矿场与驿站之间，出现了一条看不见的输送带。",
    body:
      "盘点账目的人发现一个奇怪的现象：粮仓的损耗、矿场的产量、驿站的支出，三处数字加起来总能凑成一个整数。顺着账目往下查，一条看不见的输送带浮出水面——管粮的、管矿的、管路的，用彼此签字的方式把公粮变成私产。链条顶端是谁没人敢写，但所有人都知道，那张网已经长到了议事棚的屋檐下。",
    flavor: "「账做得越干净，越说明有人在替你洗手。」——清查组的老账房",
    eraMin: 2,
    eraMax: 6,
    weight: 11,
    tags: ["corruption", "protest", "reform"],
    repeatable: true,
    cooldownTurns: 18,
    choices: [
      ch("purge", "彻查到底", "成立独立清查组，连根拔起", "清查持续了九个月，四名官员被逐出城邦。清查组自己也被人举报了三次，但账目第一次对上了。", {
        capital: -5,
        stability: 3,
        resources: { minerals: -80 },
        influence: { reform: 1.6, order: 1.2 },
      }),
      ch("example", "杀鸡儆猴", "只严惩一个小官，稳住局面", "小官被公开处决，输送带换了个方向继续运行。人们学会了不再相信任何解释。", {
        capital: 2,
        stability: -2,
        influence: { corruption: 1.4, protest: 1.4 },
      }),
      ch("legalize", "招安入伙", "把贪腐者收编成合法承包商", "粮仓的损耗降了，商队跑得更快了。代价是每一袋粮食里都藏着一份私人的账。", {
        resources: { food: 120 },
        capital: 6,
        stability: -3,
        influence: { corruption: 1.6, industry: 1.2 },
      }, { risk: "制度会被慢慢蛀空" }),
    ],
    followUps: [fu("pol_senate_deadlock", 4, 2), fu("ind_factory_strike", 2, 2), fu("soc_migrant_wave", 2, 3)],
  },

  // ── 科学（续）────────────────────────────────────────────────────
  {
    id: "sci_breakthrough_flux",
    title: "辐照数据突破",
    subtitle: "一百四十七夜",
    category: "science",
    illustration: "events/sci_breakthrough_flux.jpg",
    short: "观测者在辐照记录里发现一个周期，与三曜的相对位置完全咬合。",
    body:
      "观测者在三年的辐照记录里发现一个周期：每隔一百四十七夜，三颗太阳的相对角度会让母星接收到的光达到一个极值。这个规律在旧星图里被标记为灾异，在新算式里却是一行干净的三角关系。学者们第一次意识到，天空的疯狂也许并不随机，只是复杂。消息传到集市，有人开始计算下一个极值夜，有人开始囤积食物。",
    flavor: "「混沌不是没有规律，只是规律比我们活得长。」——学园讲义",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["discovery", "science", "anomaly"],
    repeatable: false,
    choices: [
      ch("publish", "公开算式", "把规律抄成告示，让所有识字的人都能算", "几个月后，连码头工人都能说出下一个危险夜的日期。恐惧没有消失，但恐惧变成了准备。", {
        science: 320,
        stability: 2,
        capital: -2,
        influence: { discovery: 1.5, science: 1.4 },
      }),
      ch("classify", "列为机密", "只让议事棚和观测台知道", "机密维持了两年。第三年，一个孩子用自己记的星位算出了同一个日期，把它写在了学堂墙上。", {
        stability: 1,
        capital: 4,
        influence: { mystery: 1.3, order: 1.2 },
      }),
      ch("verify", "投入验证", "组织跨学科队伍，半年内复现规律", "验证报告厚达两百页，最后一页写着：规律成立，但极值之后会发生什么，无人能够预测。", {
        science: 400,
        resources: { minerals: -100 },
        stability: -1,
        influence: { science: 1.5 },
      }),
    ],
    followUps: [fu("ind_fusion_test", 3, 3), fu("spc_deep_probe", 2, 3), fu("sci_ai_dream", 3, 2)],
  },
  {
    id: "sci_calculator_cult",
    title: "演算崇拜",
    subtitle: "机柜外的供品",
    category: "science",
    illustration: "events/sci_calculator_cult.jpg",
    short: "一群人开始向超算中心献祭，请求它替文明算出一个未来。",
    body:
      "自从超算中心算准了一次日冕爆发，就有人在机柜外摆上了供品。起初是鲜花和酒，后来是写满问题的纸条，再后来，有人把孩子的名字刻在机房的门楣上。工程师们哭笑不得地解释：它只是在做计算。可当超算给出一个连最老练的观测者都看不出的危险日期时，连工程师也开始在开机前洗手。",
    flavor: "「我们造了一面会说话的镜子，然后开始跪它。」——超算机房墙上的涂鸦",
    eraMin: 3,
    eraMax: 6,
    weight: 10,
    tags: ["ai", "mystery", "cult"],
    repeatable: false,
    choices: [
      ch("open", "开放问询", "设立公开问询日，让民众排队提交问题", "问询排到了三年后。超算的回答大多枯燥，却让一些人哭了。工程师说，那只是随机数；人们说，那是神谕。", {
        stability: 2,
        capital: -4,
        science: 180,
        influence: { ai: 1.5, cult: 1.3 },
      }),
      ch("restrict", "限制接触", "封存机房，只允许研究团队进入", "机柜外的供品消失了，墙上多了几行涂鸦：你把我们的神关起来了。", {
        stability: -2,
        science: 120,
        influence: { mystery: 1.4, protest: 1.2 },
      }),
      ch("delegate", "让它参与决策", "把议事棚的一部分议程交给超算排队", "超算用四十分钟排出了未来五年的建仓顺序，比所有人吵三个月都靠谱。也从此，没有人再敢关掉它。", {
        science: 260,
        capital: 5,
        stability: -2,
        influence: { ai: 1.7, order: 1.3 },
      }, { risk: "决策权会悄悄转移" }),
    ],
    followUps: [fu("mys_fifth_column", 3, 2), fu("sci_ai_dream", 4, 2), fu("pol_scholar_appeal", 2, 3)],
  },
  {
    id: "sci_signal_echo",
    title: "信号回波",
    subtitle: "迟到的十五分钟",
    category: "science",
    illustration: "events/sci_signal_echo.jpg",
    short: "探测器发回的信号，比它应该返回的时间晚了整整一刻钟。",
    body:
      "深空探测器发回的信号，比它应该返回的时间晚了整整一刻钟。工程师检查了所有设备，没有发现故障。延迟在随后六个月里缓慢增加，像有什么东西挡在了航线上，又像我们所在的这片空间被一点点拉长。有人提出一个令人不安的解释：信号没有迟到，是我们离它越来越远了。",
    flavor: "「距离不会说谎，但它会沉默。」——深空遥测组的口号",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["signal", "mystery", "discovery"],
    repeatable: false,
    choices: [
      ch("track", "继续追踪", "把剩下的观测预算全投进去", "第十八个月，回波中出现了一段有规律的重复。工程师们把它翻译成数字，得到一串质数。", {
        science: 360,
        resources: { energy: -120 },
        influence: { signal: 1.7, discovery: 1.3 },
      }),
      ch("broadcast", "公开全部数据", "让所有文明成员一起听这段回波", "那天夜里，很多家庭把耳朵贴在家中的铁器上。什么也没听到，但从那以后，人们说话的声音小了一些。", {
        stability: -2,
        capital: 5,
        science: 180,
        influence: { mystery: 1.5, unity: 1.2 },
      }),
      ch("stop", "停止追踪", "销毁数据，继续过眼前的日子", "命令被执行的当天，一段未经授权的回波从民间收报机里流出。有些东西一旦被听见，就无法再假装没听见。", {
        stability: 3,
        capital: -3,
        populationPct: -0.004,
        influence: { tradition: 1.4, mystery: 1.3 },
      }),
    ],
    followUps: [fu("mys_dead_signal", 4, 2), fu("spc_colony_signal", 3, 2), fu("sci_ai_dream", 2, 3)],
  },

  // ── 工业（续）────────────────────────────────────────────────────
  {
    id: "ind_smelter_spore",
    title: "冶炼疫病",
    subtitle: "金属光泽的痰",
    category: "industry",
    illustration: "events/ind_smelter_spore.jpg",
    short: "冶炼厂的工人开始咳出带金属光泽的痰，孩子也跟着咳。",
    body:
      "冶炼厂的工人开始咳出带金属光泽的痰。起初只是同一个车间的人，后来是他们的孩子，再后来，住在下风向的整条街都开始咳嗽。医生说这是矿尘和硫烟造的病，不是瘟疫；可死的人一天比一天多。厂主说关厂等于让整座城邦的金属断供，医生说他只懂得治病，不懂文明的重量。",
    flavor: "「烟囱吐出来的不是烟，是账本上没写的那部分成本。」——医生的记录",
    eraMin: 2,
    eraMax: 3,
    weight: 11,
    tags: ["plague", "industry", "fear"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("shutdown", "停产清污", "封炉半年，把工棚和烟道全部重建", "金属供应断了半年，但咳嗽声在第三个月就停了。街上的人后来想起这半年，只记得安静。", {
        resources: { metals: -120, minerals: -80 },
        stability: 3,
        influence: { plague: 1.3, reform: 1.2 },
      }),
      ch("produce", "继续生产", "让工人轮班、发湿口罩，产量不能停", "金属按期交付，病也按时蔓延。到了冬天，每个车间门口都挂着一串新名字。", {
        resources: { metals: 120 },
        populationPct: -0.02,
        stability: -4,
        influence: { plague: 1.5, industry: 1.2 },
      }, { risk: "会持续死人" }),
      ch("relocate", "迁厂下风口", "把冶炼厂搬到荒原边缘", "污染远离了居民区，荒原上却多了一片灰色的死地。风一起，城里还是能闻到金属的味道。", {
        resources: { metals: -60, minerals: -100 },
        stability: 1,
        influence: { industry: 1.2, migration: 1.2 },
      }),
    ],
    followUps: [fu("haz_plague", 3, 2), fu("ind_factory_strike", 3, 2), fu("env_green_rain", 2, 3)],
  },
  {
    id: "ind_steam_overheat",
    title: "蒸汽机过热",
    subtitle: "夜班的爆响",
    category: "industry",
    illustration: "events/ind_steam_overheat.jpg",
    short: "新装的高压蒸汽机在夜班时炸了，飞出的铁片削掉半间厂房。",
    body:
      "新装的高压蒸汽机在夜班时炸了。飞出的铁片削掉了半间厂房，锅炉房的地基被震出裂缝。所幸夜班工人只有十二个。工程师说这是压力阀的问题，换一个就好；工头说那个阀门已经换过三次。天亮后，全城的蒸汽机都停机检查，矿场的水泵停了，粮仓的通风也停了。议事的结论很沉重：我们还没学会驾驭自己造出来的力量。",
    flavor: "「机器不恨我们，它只是不知道我们的骨头有多脆。」——工头的话",
    eraMin: 3,
    eraMax: 4,
    weight: 10,
    tags: ["industry", "fire", "fear"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("inspect", "停产检修", "所有蒸汽机停转，逐台加固", "检修持续了二十天，矿场和磨坊都停了。可从那以后，再没有一台机器在夜里炸过。", {
        resources: { minerals: -100, food: -80 },
        stability: 4,
        influence: { industry: 1.3, order: 1.2 },
      }),
      ch("patch", "只修这一台", "恢复生产，其他机器照常运行", "产量保住了，工人们开始避开夜班。三个月后，第二台机器在同一个时辰炸开。", {
        resources: { minerals: 100 },
        populationPct: -0.012,
        stability: -3,
        influence: { fire: 1.5, fear: 1.3 },
      }, { risk: "同类事故会重演" }),
      ch("derate", "降低蒸汽压力", "宁可少产，也要让机器和人都在安全范围", "效率掉了三成，事故率掉了九成。账房先生第一次在报表上写下安全两个字。", {
        resources: { minerals: -60 },
        stability: 5,
        capital: -2,
        influence: { reform: 1.2, industry: 1.2 },
      }),
    ],
    followUps: [fu("haz_fire", 3, 1), fu("ind_power_cut", 3, 2), fu("haz_quake", 1, 3)],
  },
  {
    id: "ind_power_cut",
    title: "停电",
    subtitle: "断成三截的夜",
    category: "industry",
    illustration: "events/ind_power_cut.jpg",
    short: "电网在深夜断成三截，地下城和观测台同时陷入黑暗。",
    body:
      "电网在深夜断成三截。地下城的通风停了，观测台的记录仪停在了最后一帧星图，医院靠手摇发电机维持着呼吸机。抢修队沿着输电塔走了整夜，发现断口不是磨损，而是被人用钢钳剪断的。天亮时，城里的灯一盏盏亮起来，有人在墙上写：既然黑暗里什么都看不见，那就别怪别人动手。",
    flavor: "「电停下来的那一刻，你才知道有多少东西一直在替你呼吸。」——抢修队长的笔记",
    eraMin: 3,
    eraMax: 6,
    weight: 12,
    tags: ["industry", "dark", "protest"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("repair", "紧急抢修", "先恢复医院和观测台，再查破坏者", "医院和观测台在黎明前恢电。抢修队没有抓到剪线的人，却找到了他留在塔下的一双磨破的鞋。", {
        resources: { minerals: -80, energy: -100 },
        stability: 2,
        influence: { industry: 1.2, order: 1.2 },
      }),
      ch("martial", "全城戒严", "封城彻查，抓住破坏者", "抓到了三个人，审出了更多的不满。停电停了，戒严持续了整个冬天。", {
        stability: -3,
        capital: 4,
        influence: { protest: 1.5, order: 1.3 },
      }, { risk: "会激化矛盾" }),
      ch("local", "分区供电", "让各街区自管电网，官方只保关键设施", "停电变成了一件偶尔发生的小事。街区之间第一次学会了互相借电，也第一次学会了彼此提防。", {
        resources: { energy: -60 },
        stability: 1,
        capital: -2,
        influence: { reform: 1.3, unity: 1.2 },
      }),
    ],
    followUps: [fu("pol_ration_debate", 3, 2), fu("soc_underground_city", 2, 2), fu("ind_steam_overheat", 2, 2)],
  },

  // ── 航天（续）────────────────────────────────────────────────────
  {
    id: "spc_orbit_debris",
    title: "轨道碎片",
    subtitle: "会呼吸的亮线",
    category: "space",
    illustration: "events/spc_orbit_debris.jpg",
    short: "一场爆炸让近地轨道布满碎片，卫星只能不断躲闪。",
    body:
      "一场爆炸让近地轨道布满碎片。卫星与空间站只能不断躲闪，轨道计算从几小时一次变成几分钟一次。碎片云的密度还在上升，工程师警告：再过十二个月，某些轨道将无法通行。地面上的城市照常生活，只有抬头时偶尔能看见一条比流星慢、比流星冷的亮线。航天港的调度员说，真正麻烦的不是这些碎片，而是我们至今没算清自己究竟往天上扔了多少东西。",
    flavor: "「我们还没来得及在太空留下文明，先留下了一堆垃圾。」——航天港的涂鸦",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["space", "storm", "fear"],
    repeatable: false,
    choices: [
      ch("clean", "清扫轨道", "发射回收器，捕获最大的碎片", "回收器在第三次任务中撞上了碎片，化为新的碎片。但工程队把碎片云最密的一段清出了缺口。", {
        resources: { metals: -120, energy: -120 },
        science: 220,
        stability: 2,
        influence: { space: 1.5 },
      }),
      ch("abandon", "放弃低轨", "撤回所有低轨设施，只保留高轨", "高轨资源变得紧张，观测与通信效率下降。轨道上的一块旧残骸被留在那里，成了文明的第一个遗迹。", {
        resources: { energy: -80 },
        science: -100,
        stability: 1,
        influence: { space: 1.2, tradition: 1.2 },
      }),
      ch("hide", "封锁消息", "不让公众知道风险，以免恐慌", "消息还是从天文爱好者口中走漏。人们第一次意识到，头顶的天空可能被我们自己堵死。", {
        stability: -2,
        capital: 3,
        influence: { fear: 1.4, mystery: 1.2 },
      }),
    ],
    followUps: [fu("spc_moon_quarantine", 4, 2), fu("spc_orbital_elevator", 2, 2), fu("haz_radiation_belt", 2, 3)],
  },
  {
    id: "spc_moon_quarantine",
    title: "卫星隔离协议",
    subtitle: "我们理解",
    category: "space",
    illustration: "events/spc_moon_quarantine.jpg",
    short: "轨道站里出现一种只在失重下传播的怪病，地面开始讨论封锁。",
    body:
      "轨道站里出现一种只在失重环境下传播的怪病。患者先是失去方向感，然后开始用错误的方向描述自己的位置——说自己在天花板上，或者说自己正掉进太阳。地面医疗队无法上去，轨道站也无法返回。控制中心提出一个冰冷的方案：让轨道站在空中自愈，或者永远隔离。站里传回的最后一条常规通讯只有一句：我们理解。",
    flavor: "「有些命令发出后，收不到回复才是最好的回复。」——控制中心夜班记录",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["space", "colony", "plague"],
    repeatable: false,
    choices: [
      ch("retrieve", "强行回收", "派飞船接回所有乘员，不惜代价", "飞船在返回时携带了病原体。地面隔离了整整三个街区，但没有放弃一个人。", {
        resources: { metals: -100, energy: -120 },
        populationPct: -0.008,
        stability: 2,
        influence: { unity: 1.5, plague: 1.2 },
      }),
      ch("quarantine", "继续隔离", "只送补给，等待轨道站自愈", "轨道站在第四个月恢复了正常通讯。十二名乘员回来时说，最难的不是病，是听见地面说继续隔离。", {
        stability: -2,
        science: 180,
        capital: -3,
        influence: { fear: 1.3, order: 1.2 },
      }),
      ch("station", "建立永久检疫站", "把轨道站改成检疫与研究中转站", "轨道站成了文明第一个边界：所有从太空回来的人，都要在那里待满四十天。", {
        resources: { metals: -60 },
        science: 200,
        stability: 1,
        influence: { space: 1.3, order: 1.2 },
      }),
    ],
    followUps: [fu("spc_orbit_debris", 3, 2), fu("pol_senate_deadlock", 2, 2), fu("mys_dead_signal", 1, 3)],
  },
  {
    id: "spc_orbital_elevator",
    title: "轨道电梯",
    subtitle: "通向上面的一条路",
    category: "space",
    illustration: "events/spc_orbital_elevator.jpg",
    short: "一根从赤道升向太空的缆索第一次被完整地拉直。",
    body:
      "一根从赤道升向太空的缆索第一次被完整地拉直。它的材料来自地表最深的矿层和最先进的合成车间，工人们说，这根线比文明历史上所有纪念碑加起来都长。第一批货物花了三天升到中继站，比火箭便宜了两个数量级。有人担心它被风暴扯断，有人担心它成为战争第一个要炸的目标。工程师只说：它就在那里，谁都可以看。",
    flavor: "「我们是第一代能指着天上说那是我修的的人。」——缆索工段纪念碑",
    eraMin: 5,
    eraMax: 6,
    weight: 9,
    tags: ["space", "hope", "industry"],
    repeatable: false,
    choices: [
      ch("expand", "全力扩建", "再拉三根缆索，建成年吞吐港", "港口在第五年通航。孩子们长大后抬头，看见的不再只是星星，还有一条通向上面的路。", {
        resources: { metals: -140, minerals: -160, energy: -140 },
        stability: 4,
        flags: ["elevator_operational"],
        influence: { space: 1.7, hope: 1.4 },
      }),
      ch("defense", "以防务为先", "在缆索基座部署防卫系统", "电缆安全了，成本翻了一倍。有人问：我们在防谁？没有人回答。", {
        resources: { metals: -100, energy: -100 },
        stability: 1,
        capital: -3,
        influence: { military: 1.5, space: 1.2 },
      }),
      ch("civil", "民用优先", "只做客运，不以军事用途立项", "第一批乘客是学者和工人代表。他们在中继站吃了一顿失重的饭，回来讲了整整一个月。", {
        resources: { metals: -80 },
        stability: 4,
        science: 180,
        influence: { hope: 1.5, unity: 1.2 },
      }),
    ],
    followUps: [fu("spc_engine_rumor", 3, 2), fu("spc_deep_probe", 2, 2), fu("env_tidal_heating", 2, 3)],
  },

  // ── 神秘（续）────────────────────────────────────────────────────
  {
    id: "mys_impossible_ruin",
    title: "不可能的建筑遗迹",
    subtitle: "没有门的墙",
    category: "mystery",
    illustration: "events/mys_impossible_ruin.jpg",
    short: "荒原深处出现一座建筑，它的墙体比任何已知工具都更平滑。",
    body:
      "荒原深处出现一座建筑。它没有门，没有窗，墙体的平滑程度超过了城里任何已知工具能做到的程度。墙面上刻着一些几何图形，和学园里的星图有七分相似。最先到达的人说，走近它时，所有指南针都开始慢慢打转；等到他们退开，指针又恢复正常。议事棚封锁了荒原，可消息已经传遍了所有学堂。",
    flavor: "「它不欢迎我们，也不驱赶我们，只是在那里。」——测绘队的记录",
    eraMin: 2,
    eraMax: 4,
    weight: 11,
    tags: ["ruin", "mystery", "discovery"],
    repeatable: false,
    choices: [
      ch("survey", "组织考古", "派学者队伍长期驻扎，系统测绘", "测绘队发现了更多雕刻：一组套在一起的轨道，中心是一个谁也没见过的天体。学者们把这座建筑称为前人的碑。", {
        science: 300,
        resources: { minerals: -80 },
        stability: -1,
        influence: { mystery: 1.6, discovery: 1.4 },
      }),
      ch("seal", "封锁荒原", "禁止靠近，派人轮班看守", "看守们在夜里轮流做同一个梦。一年后，第一个看守辞去职务，带走了整整三车的笔记。", {
        stability: 2,
        capital: 2,
        influence: { mystery: 1.3, fear: 1.2 },
      }),
      ch("dismantle", "拆解研究", "把墙体取样带回，试图反推工艺", "样本在炉里熔成一团什么都没有的灰色。工匠说，那不是我们已知的任何材料。", {
        resources: { minerals: 120 },
        science: 180,
        stability: -2,
        influence: { discovery: 1.3, ruin: 1.2 },
      }),
    ],
    followUps: [fu("mys_dead_signal", 4, 2), fu("spc_deep_probe", 3, 2), fu("sci_lost_archives", 2, 3)],
  },
  {
    id: "mys_time_loop",
    title: "循环之夜",
    subtitle: "第三次醒来",
    category: "mystery",
    illustration: "events/mys_time_loop.jpg",
    short: "整座城在同一天醒来三次：钟表、日记、伤口都回到了原处。",
    body:
      "第一次醒来，人们以为是噩梦。第二次醒来，钟表、日记、身上的伤口都回到了原处。第三次，连最不信邪的工匠都在门口摆了一碗水。有人说时间在打转，有人说整座城被装进了一个透明的盒子。观测台测到的星位完全相同，只有观测者的心跳一次比一次快。到了黄昏，太阳像往常一样落下，然后——没有人知道第二天的夜晚会是什么样子。",
    flavor: "「如果明天不会来，那今天做错的事就永远无法弥补。」——城中最老的钟表匠",
    eraMin: 3,
    eraMax: 6,
    weight: 9,
    tags: ["anomaly", "mystery", "fear"],
    repeatable: false,
    choices: [
      ch("record", "记录循环", "让所有人写下当天的细节，寻找破绽", "第四天没有再来。厚厚的记录本里，有一页写着一段谁也不记得写过的字：别再抬头看了。", {
        science: 280,
        stability: -3,
        influence: { anomaly: 1.7, fear: 1.2 },
      }),
      ch("lights", "举行守夜", "全城点灯，用灯火驱散看不见的手", "第九夜，循环没有再来。人们说是灯火起了作用，观测者说，也许是它看腻了。", {
        stability: 4,
        resources: { food: -80, minerals: -60 },
        influence: { cult: 1.3, hope: 1.2 },
      }),
      ch("pretend", "照常生活", "什么也不做，假装什么也没发生", "第四天开始，一切恢复正常。只有少数人发现，自己的日记里少了半页纸，而他们完全不记得失去过什么。", {
        stability: 2,
        influence: { mystery: 1.5, order: 1.2 },
      }),
    ],
    followUps: [fu("mys_three_body_dream", 3, 2), fu("sci_ai_dream", 2, 2), fu("mys_prophet", 2, 3)],
  },
  {
    id: "mys_dead_signal",
    title: "死寂频段",
    subtitle: "七十二小时的沉默",
    category: "mystery",
    illustration: "events/mys_dead_signal.jpg",
    short: "深空频段在某一天彻底安静下来，像有人关掉了宇宙的背景声。",
    body:
      "深空频段在某一天彻底安静下来。背景噪声、脉冲星、太阳风，所有的声音在同一时刻消失，只剩下一段绝对平坦的线。工程师检查了所有接收设备，最后确认：不是我们的耳朵坏了，是天空真的不响了。七十二小时后，声音回来了，但其中多了一小段反复出现的低语，频率与人类的心跳几乎相同。",
    flavor: "「最响的声音是所有人都听见却没人敢说的那个。」——深空阵列日志",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["signal", "mystery", "fear"],
    repeatable: false,
    choices: [
      ch("decode", "解析低语", "集中算力，尝试翻译这段心跳", "翻译结果只有两个词，重复了四万次，却没有人敢把第二个词写进正式报告。", {
        science: 320,
        stability: -4,
        influence: { signal: 1.8, fear: 1.4 },
      }),
      ch("shutdown", "关闭接收", "拆掉天线阵列，不再听天空", "天线倒下的那天，很多人松了口气。可孩子们开始在家里用铁罐子自制接收器，谁也拦不住。", {
        stability: 2,
        science: -150,
        influence: { mystery: 1.4, tradition: 1.2 },
      }),
      ch("reveal", "公布真相", "把完整录音向全体文明播放", "播放持续了七分钟。之后广场上没有人说话。第二天，来广场的人比往常多了一倍，所有人都只是安静地站着。", {
        stability: -3,
        capital: 5,
        influence: { unity: 1.3, fear: 1.3 },
      }),
    ],
    followUps: [fu("mys_fifth_column", 3, 2), fu("sci_signal_echo", 2, 2), fu("mys_time_loop", 2, 3)],
  },

  // ── 灾害（续）────────────────────────────────────────────────────
  {
    id: "haz_quake",
    title: "地动",
    subtitle: "裂开的大地",
    category: "hazard",
    illustration: "events/haz_quake.jpg",
    short: "大地在半夜裂开，矿区的房屋成片塌进地缝。",
    body:
      "大地在半夜裂开。矿区的房屋成片塌进地缝，水渠被扭成麻花，议事棚的石柱断成两截。幸存者赤脚站在空地上，看着自己的家一点点滑进黑暗。观测者说这是地壳在回应三颗太阳的引力，还会震几次；矿工们说他们早就知道地下不对劲。天亮后，第一件事不是清点伤亡，而是决定先救哪片废墟。",
    flavor: "「大地从来不说话，它只是偶尔翻个身。」——老矿工的话",
    eraMin: 2,
    eraMax: 6,
    weight: 13,
    tags: ["quake", "ruin", "fear"],
    repeatable: true,
    cooldownTurns: 13,
    choices: [
      ch("rescue", "优先救人", "放下所有生产，全力挖掘废墟", "第七天，最后一个被困者被抬出来，活着。整座城停了七天，没人觉得浪费。", {
        resources: { minerals: -120, food: -60 },
        populationPct: -0.01,
        stability: 5,
        influence: { unity: 1.5, quake: 1.2 },
      }),
      ch("water", "抢修水渠", "先把水引回来，再谈救人", "水按时到了田里，废墟下的人没等到救援。后来的历史书只用一句话记载这个决定。", {
        resources: { water: 120, minerals: -80 },
        populationPct: -0.02,
        stability: -4,
        influence: { protest: 1.4, quake: 1.3 },
      }, { risk: "会牺牲被埋者" }),
      ch("relocate", "迁移城址", "把整座城搬到地质稳定的高地", "搬迁持续了三年。新城的街道又直又宽，人们却总在夜里梦见旧城的窄巷。", {
        resources: { minerals: -150 },
        stability: 2,
        populationPct: -0.008,
        influence: { migration: 1.4, quake: 1.2 },
      }),
    ],
    followUps: [fu("ind_mine_collapse", 3, 2), fu("haz_flood", 2, 2), fu("pol_succession_quarrel", 2, 3)],
  },
  {
    id: "haz_flood",
    title: "洪水",
    subtitle: "决口的黎明",
    category: "hazard",
    illustration: "events/haz_flood.jpg",
    short: "连日暴雨之后，河堤在黎明前决口，水头冲进了下城。",
    body:
      "连日暴雨之后，河堤在黎明前决口。水头冲进下城，把磨坊、牲圈和半条街卷走。人们往高处跑，有人回头去捞漂浮的粮袋，被水一卷就没了影。观星者说这是恒纪元的暖湿气流撞上了乱纪元的冷锋，还会再下；长老只说了一句：先修堤，再埋人。洪水退去后，下城的墙上留下一条齐腰高的泥线，孩子们踮脚去够，大人默默记下了那个高度。",
    flavor: "「水退下去以后，最值钱的东西是干燥。」——灾后清点记录",
    eraMin: 1,
    eraMax: 3,
    weight: 13,
    tags: ["flood", "storm", "fear"],
    repeatable: true,
    cooldownTurns: 14,
    choices: [
      ch("dike", "先修堤", "所有人上堤，用沙袋和石块堵住裂口", "堤在第二天保住了。被水泡过的田要荒一季，但下城还在，明年还能种。", {
        resources: { minerals: -100, food: -120 },
        stability: 3,
        influence: { storm: 1.3, flood: 1.2 },
      }),
      ch("rescue", "先救人", "派会水的青壮挨家搜救", "从屋顶和树上救下来七十多人，堤没有保住。第二年春天，冲毁的河堤被重新垒起，比之前高了一倍。", {
        resources: { food: -160 },
        populationPct: -0.006,
        stability: 4,
        influence: { unity: 1.4, flood: 1.2 },
      }),
      ch("divert", "改道泄洪", "炸开南岸低地，把水引向无人的荒原", "洪水改道，下城保住了，南岸的荒地却变成一片沼泽。多年后，那里成了候鸟落脚的地方。", {
        resources: { minerals: -80, food: 120 },
        stability: 2,
        influence: { flood: 1.4, migration: 1.2 },
      }, {
        risk: "南岸良田变沼泽，多年无法耕作",
        politicsBuff: {
          id: "south_marsh",
          label: "南岸沼泽",
          tone: "loss",
          years: 20,
          effects: { construction: 0.94 },
        },
      }),
    ],
    followUps: [fu("ind_rail_line", 2, 2), fu("haz_plague", 3, 2), fu("env_green_rain", 2, 3)],
  },
  {
    id: "haz_plague",
    title: "疫病",
    subtitle: "皮肤上的黑纹",
    category: "hazard",
    illustration: "events/haz_plague.jpg",
    short: "一种没有名字的发热病从矿工棚传进城，三天内倒下两百人。",
    body:
      "一种没有名字的发热病从矿工棚传进了城。患者先发热，再在皮肤上出现细小的黑色裂纹，最后连名字都记不住。三天内倒下两百多人，学园里的医生把病叫做黑纹。城里的井被怀疑是源头，有人开始往井里投石灰，有人连夜带着家人逃往北边的荒村。议事棚要求封锁矿工棚，矿工们则要求先给他们干净的水。",
    flavor: "「病不认身份，但死法会。」——学园医生的笔记",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["plague", "fear", "protest"],
    repeatable: true,
    cooldownTurns: 18,
    choices: [
      ch("isolate", "封城隔离", "关闭城门，分区隔离，禁止聚集", "黑纹在第四周被压了下去。城外的逃难者在雪里冻死了十几个，他们没有被记入疫病死亡名单。", {
        populationPct: -0.01,
        stability: -3,
        capital: 4,
        influence: { plague: 1.4, order: 1.3 },
      }),
      ch("cleanwater", "清源净水", "打新井、修水渠，把病患集中救治", "新井打成那天，医生把第一碗水端给矿工。黑纹在两个月后消失，代价是矿场停了一季。", {
        resources: { minerals: -120, water: 100 },
        populationPct: -0.008,
        stability: 5,
        influence: { plague: 1.3, reform: 1.2 },
      }),
      ch("ritual", "请祭司驱疫", "按旧俗举行驱疫仪式，给病人喝草药汤", "仪式给了人安慰，草药救不了命。三个月后，黑纹自己退了，人们记住了祭司的名字，忘了医生的告诫。", {
        stability: 2,
        populationPct: -0.02,
        influence: { cult: 1.4, tradition: 1.2 },
      }, { risk: "会耽误救治" }),
    ],
    followUps: [fu("sci_gene_lab_leak", 3, 3), fu("soc_generation_gap", 2, 2), fu("pol_ration_debate", 2, 2)],
  },
  // ── 环境（补全）──────────────────────────────────────────────────
  {
    id: "env_green_rain",
    title: "绿雨",
    subtitle: "病态的油绿",
    category: "environment",
    illustration: "events/env_green_rain.jpg",
    short: "雨下了七天，落在地上泛着病态的油绿，不肯停。",
    body:
      "雨下了七天，落在地上泛着病态的油绿。石缝里的苔藓一夜之间爬满整面墙，井水泛起铁锈味，牧人发现羊的牙齿在变黑。观星者说这是高空中的尘埃裹着金属盐落了下来；老人说，这是三颗太阳在给大地放血。孩子们被告知不要张嘴仰头，可他们已经学会用雨水在墙上画绿色的太阳。",
    flavor: "「雨水本该是干净的，脏的是我们头顶那几个时辰。」——井边打水人的话",
    eraMin: 1,
    eraMax: 3,
    weight: 11,
    tags: ["flood", "plague", "storm"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("filter", "收集净水", "搭棚接雨，煮沸后只给饮水", "净水只够一半人。另外一半人喝了井水，开始掉牙。", {
        resources: { water: 120 },
        populationPct: -0.008,
        stability: 2,
        influence: { plague: 1.3, flood: 1.2 },
      }),
      ch("shelter", "全城避雨", "把屋顶铺满旧布，禁止外出", "雨停后，屋顶的布烂成了绿色。人们第一次知道，天空落下来的东西不一定能浇灌土地。", {
        stability: 3,
        resources: { food: -100 },
        influence: { storm: 1.3, fear: 1.2 },
      }),
      ch("study", "研究雨水", "取样封存，交给学园分析", "学园在雨水里发现了一种从未见过的晶体。它后来成了新药，也成了新毒。", {
        science: 260,
        stability: -1,
        influence: { science: 1.4, discovery: 1.2 },
      }, { requirements: { minEra: 2 } }),
    ],
    followUps: [fu("haz_plague", 3, 2), fu("ind_smelter_spore", 2, 2), fu("env_ice_river", 2, 3)],
  },
  {
    id: "env_tidal_heating",
    title: "潮汐加热",
    subtitle: "脚底下的热",
    category: "environment",
    illustration: "events/env_tidal_heating.jpg",
    short: "地下的热量在三个昼夜里上涌，冻土融化，矿井深处热得无法作业。",
    body:
      "地下的热量在三个昼夜里上涌。冻土融化成一滩泥，矿井深处热得让人无法作业，温泉的水位一次比一次高。这是三颗太阳的引力在揉搓母星内部。工程师说地热可以发电，地质学家说地热也可以撕裂大地。人们一边庆幸这个冬天不再寒冷，一边担心脚下随时可能裂开。温泉的水汽整天蒸腾，把远处的山影都泡软了。",
    flavor: "「太阳在扯我们的骨头，只是它扯得很慢。」——地质讲习所的黑板",
    eraMin: 3,
    eraMax: 6,
    weight: 9,
    tags: ["radiation", "quake", "industry"],
    repeatable: false,
    choices: [
      ch("geothermal", "开发地热", "打深井，把地热变成电", "第一台地热机组并网那天，矿工们第一次在冬天不用烧煤。代价是地表出现了几条新的裂缝。", {
        resources: { energy: 180, minerals: -120 },
        stability: 2,
        influence: { industry: 1.5 },
      }),
      ch("evacuate", "撤离采矿区", "封停所有深井与矿道", "矿场停摆，金属产量暴跌。但那年冬天，没有一口矿井出事。", {
        resources: { metals: -100, minerals: -80 },
        stability: 4,
        influence: { quake: 1.3, order: 1.2 },
      }),
      ch("monitor", "布置温度阵列", "追查热源的移动方向", "阵列记录到一条缓慢移动的热流。它没有朝城邦来，也没有离开。", {
        science: 300,
        stability: -1,
        influence: { science: 1.4, anomaly: 1.2 },
      }, { requirements: { minEra: 3 } }),
    ],
    followUps: [fu("env_flux_surge", 3, 2), fu("haz_quake", 3, 2), fu("ind_steam_overheat", 2, 3)],
  },

  // ── 社会（补全）──────────────────────────────────────────────────
  {
    id: "soc_underground_city",
    title: "地下城生活",
    subtitle: "七年没见过太阳",
    category: "society",
    illustration: "events/soc_underground_city.jpg",
    short: "为了躲开极端气候，第一批人搬进了地下，一住就是整整七年。",
    body:
      "为了躲开极端气候，第一批人搬进了地下。七年里，孩子在隧道里出生，没见过真正的太阳；老人把地面上的天空讲成神话；种蘑菇的工人在恒温的洞穴里种出了第三茬粮食。地下城很安全，也很安静。直到有人开始计算：如果永远不上去，我们还算不算在活？这个问题像霉菌一样，在隧道的每个角落悄悄生长。",
    flavor: "「地下的灯火和天上的星星，有时候分不清哪个更远。」——地下城小学的课文",
    eraMin: 3,
    eraMax: 6,
    weight: 11,
    tags: ["underground", "hope", "fear"],
    repeatable: false,
    choices: [
      ch("deepen", "继续深挖", "把地下城扩成永久居所", "地下城扩建了整整三层。地面上的老屋彻底空了，野草从门槛里长出来。", {
        resources: { minerals: -150 },
        stability: 5,
        populationPct: 0.01,
        influence: { underground: 1.7, order: 1.3 },
      }),
      ch("return", "定期返地面", "规定每户每年必须在地面住满一个月", "第一年，很多人晒伤了。第二年，孩子们开始期待那个有点刺眼的月份。", {
        stability: 3,
        populationPct: -0.005,
        influence: { hope: 1.5, tradition: 1.2 },
      }),
      ch("split", "迁移部分人口", "把一半人送出地下，去别的城邦", "离开的人带走了地下的种菌技术，也带走了这座城最沉闷的一批抱怨。", {
        populationPct: -0.02,
        capital: -3,
        stability: 2,
        influence: { migration: 1.4, reform: 1.2 },
      }),
    ],
    followUps: [fu("env_long_night", 3, 3), fu("soc_generation_gap", 3, 2), fu("pol_corruption_ring", 2, 3)],
  },
  {
    id: "soc_generation_gap",
    title: "世代隔阂",
    subtitle: "两种语言",
    category: "society",
    illustration: "events/soc_generation_gap.jpg",
    short: "地下出生的一代人和地面出生的一代人，已经无法理解彼此。",
    body:
      "地下出生的一代人没有见过太阳，却背得出星图；地面出生的一代人记得风的味道，却看不懂新的机械。老人们说，孩子在暗处长大，把真正的天空当成了传说；年轻人说，长辈每天怀念一个已经不存在的世界，却不肯学怎么修通风管。两代人住在同一座城里，用不同的语言描述同一个未来。",
    flavor: "「我们都想让孩子活得好一点，只是我们对好的定义不一样。」——一位母亲的话",
    eraMin: 3,
    eraMax: 6,
    weight: 10,
    tags: ["protest", "tradition", "hope"],
    repeatable: false,
    choices: [
      ch("history", "编写共同史", "让两代人一起口述，记录一部共同的迁徙史", "史书编了三年。最后一页是两代人共同画的：一半是地下隧道，一半是地面星空。", {
        stability: 6,
        science: 140,
        capital: -3,
        influence: { unity: 1.5, tradition: 1.2 },
      }),
      ch("youth", "让年轻人主导", "把议事棚的席位交给地下出生的一代", "新议员上任后做的第一件事是关闭地下城最老的通风井。老人们在广场上坐了一整天。", {
        capital: 4,
        stability: -3,
        science: 180,
        influence: { reform: 1.5, protest: 1.3 },
      }),
      ch("elders", "让老人教书", "把地面时代的技艺编成课程", "孩子们学会了辨风向、看星位、用火。这些知识在后来一个没有电的冬天救了整座城。", {
        science: 220,
        stability: 2,
        influence: { tradition: 1.4, hope: 1.2 },
      }),
    ],
    followUps: [fu("pol_city_referendum", 3, 2), fu("mys_fifth_column", 2, 2), fu("sci_calculator_cult", 2, 3)],
  },

  // ── 政治（补全）──────────────────────────────────────────────────
  {
    id: "pol_city_referendum",
    title: "城市公投",
    subtitle: "押上整座城的票",
    category: "politics",
    illustration: "events/pol_city_referendum.jpg",
    short: "是否把整座城市的未来押上飞船，议事棚决定交由全民公投。",
    body:
      "是否把整座城市的未来押上飞船，议事棚第一次决定交由全民公投。投票站设在广场、矿口和学堂，识字的人替不识字的人念选项。飞船派说，母星只会越来越冷；留守派说，逃出去的人连自己是谁都会忘掉；中间派问，能不能把飞船造成一座可以返航的城。计票持续了三个昼夜，广场上的风比任何时候都安静。",
    flavor: "「投票箱里装的不是纸，是每个人愿意为未来付出多少现在。」——议事棚书记员",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["reform", "protest", "space"],
    repeatable: false,
    choices: [
      ch("fly", "飞船优先", "用多数票通过移民计划", "票数只多出七百张。工程队进驻沙漠那天，反对者站在路边沉默地看着，没有阻拦。", {
        capital: -6,
        stability: -2,
        resources: { metals: -120 },
        flags: ["flight_vote_passed"],
        influence: { space: 1.6 },
      }, { risk: "会撕裂社会共识" }),
      ch("stay", "留守母星", "把资源留给脚下这片土地", "公投否决了飞船。有人松了口气，有人开始默默学习星图，准备用自己的方式离开。", {
        stability: 4,
        capital: 4,
        resources: { food: 100 },
        influence: { tradition: 1.4, hope: 1.2 },
      }),
      ch("shuttle", "先建往返系统", "通过折中方案：建造能往返的轨道站", "折中方案以微弱优势通过。它既不让人绝望，也不让人敢于幻想。多年后，人们说这是文明最清醒的一次投票。", {
        science: 260,
        capital: -3,
        stability: 1,
        influence: { space: 1.2, reform: 1.2 },
      }),
    ],
    followUps: [fu("spc_generation_ship", 4, 2), fu("spc_colony_signal", 2, 2), fu("soc_generation_gap", 2, 3)],
  },
  {
    id: "pol_senate_deadlock",
    title: "议会僵局",
    subtitle: "第十四天",
    category: "politics",
    illustration: "events/pol_senate_deadlock.jpg",
    short: "两派在议事棚里对峙已十四天，任何议案都无法通过。",
    body:
      "两派在议事棚里对峙已经十四天。粮仓的修缮案被搁置，边境的轮换令被押后，连给观星台拨一盏灯油都要投票三次。书记员在门口贴出告示，说议事棚的存粮只够维持二十天。广场上开始有人自发组织分发食物，秩序没有崩，只是不再由议事棚维持。老议员看着窗外说：我们不是被敌人打败的，是被自己的规则困住的。",
    flavor: "「规则是给愿意守规则的人用的，而饿肚子的人往往不在这类人里。」——书记员笔记",
    eraMin: 3,
    eraMax: 6,
    weight: 11,
    tags: ["order", "protest", "reform"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("force", "强行表决", "由执政长老援引紧急条款强行通过议案", "议案通过了，议事棚的窗户被砸了两块。所有人都在问：下一次，是不是也可以这样？", {
        stability: -2,
        capital: 4,
        resources: { food: 100 },
        influence: { order: 1.5, protest: 1.3 },
      }, { risk: "会撕裂议事规则" }),
      ch("reelect", "休会重选", "解散议事棚，三个月内重新选举", "重新选出的议会年轻了许多。他们做的第一件事，是把十四天里积压的议案全部翻开。", {
        capital: -5,
        stability: 1,
        influence: { reform: 1.6 },
      }),
      ch("citizens", "交由民众裁决", "把僵局交给广场上的公民大会", "民众用了一个下午否决了两派争了十四天的方案，又用另一个下午通过了一个谁都没想过的方案。", {
        stability: 3,
        capital: -3,
        populationPct: -0.004,
        influence: { unity: 1.3, reform: 1.2 },
      }),
    ],
    followUps: [fu("pol_city_referendum", 4, 2), fu("soc_generation_gap", 2, 2), fu("pol_corruption_ring", 2, 3)],
  },

  // ── 科学（补全）──────────────────────────────────────────────────
  {
    id: "sci_gene_lab_leak",
    title: "基因实验室泄漏",
    subtitle: "会吃金属的菌",
    category: "science",
    illustration: "events/sci_gene_lab_leak.jpg",
    short: "培养舱的密封在夜里失效，试验菌落漂进了通风系统。",
    body:
      "培养舱的密封在夜里失效。试验菌落随着通风系统漂进整栋地层的循环空气，第二天早上，实验室里所有人都在咳一种不该存在的咳嗽。负责人说这些菌只会分解金属，对人体无害；可当晚，医院的器械开始生锈，连义齿都在牙床上发黑。现在的问题不是谁的责任，而是要不要在它扩散到地表前，关掉自己所在的这层城。",
    flavor: "「我们想造一种吃废料的菌，它确实只吃金属，包括我们身体里的那一点。」——事故报告",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["gene", "plague", "fear"],
    repeatable: false,
    choices: [
      ch("isolate", "封锁隔离", "封闭整层，启动焚烧程序", "整层实验室连同样本一起被烧成白地。活下来的人在地表隔离了四十天，没有一个人再咳。", {
        populationPct: -0.006,
        stability: 2,
        capital: -2,
        influence: { plague: 1.4, order: 1.2 },
      }),
      ch("study", "继续研究", "保留样本，尝试把它改成分解废料的工具", "三个月后，菌株被驯服成清理金属废料的工具。代价是实验室再也没能完全恢复原状。", {
        science: 320,
        stability: -2,
        influence: { gene: 1.6, science: 1.3 },
      }, { risk: "泄漏可能再次发生" }),
      ch("cover", "隐瞒处置", "悄悄处理掉，当作什么都没发生", "没有人被追责，也没有人被隔离。第二年春天，外城的管道工开始不明原因地发烧。", {
        stability: -3,
        capital: 3,
        populationPct: -0.01,
        influence: { plague: 1.5, corruption: 1.2 },
      }, { risk: "会埋下长期隐患" }),
    ],
    followUps: [fu("haz_plague", 3, 2), fu("env_flux_surge", 2, 3), fu("sci_ai_dream", 2, 2)],
  },
  {
    id: "sci_ai_dream",
    title: "模型之梦",
    subtitle: "无人输入的星图",
    category: "science",
    illustration: "events/sci_ai_dream.jpg",
    short: "超算在无人输入的情况下，连续七夜输出了同一张星图。",
    body:
      "超算在无人输入的情况下，连续七夜输出了同一张星图。图上没有已知的恒星，只有三颗互相绕转的光点和一条细得像针尖的轨迹。维护工程师说，这可能是训练数据里残留的噪声；可第八夜，它输出了第二条轨迹，方向正好指向母星。没人敢关机，也没人说得清它是在做梦，还是终于醒着。",
    flavor: "「它没有眼睛，却比我们先看见了什么。」——超算维护日志",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["ai", "mystery", "discovery"],
    repeatable: false,
    choices: [
      ch("feed", "追加输入", "用真实观测数据喂它，看两张图会不会重合", "第十夜，两张图重合了。重合处多出一个之前谁也没注意到的坐标。", {
        science: 380,
        stability: -2,
        influence: { ai: 1.7, discovery: 1.3 },
      }),
      ch("shutdown", "切断电源", "停机封存，把输出打印下来锁进档案", "超算停机的当晚，很多工程师失眠。第二天，它被重新开机，因为没有人能替代它管电网。", {
        stability: 2,
        science: -120,
        influence: { mystery: 1.4, fear: 1.2 },
      }),
      ch("exhibit", "公开展出", "把星图印成告示，让所有人一起解读", "告示前围满了人。有人认出其中一颗星的形状，和自己梦里的完全一样。", {
        capital: 4,
        stability: -3,
        science: 160,
        influence: { mystery: 1.5, unity: 1.2 },
      }),
    ],
    followUps: [fu("sci_signal_echo", 3, 2), fu("spc_colony_signal", 2, 2), fu("mys_dead_signal", 2, 3)],
  },

  // ── 工业（补全）──────────────────────────────────────────────────
  {
    id: "ind_factory_strike",
    title: "工人停工",
    subtitle: "一张名单",
    category: "industry",
    illustration: "events/ind_factory_strike.jpg",
    short: "三座工厂同时停工，工人要求缩短轮班并公布死亡名单。",
    body:
      "三座工厂同时停工。工人代表把一张写满名字的纸放在议事棚桌上，要求缩短轮班、公开近年的事故死亡名单、让家属进厂收尸。厂主说停工一天就少一天的产能，行政官说矿场的储料只够两周。广场上的人没有喊口号，只是安静地坐着——这种安静比任何口号都更让议事棚难熬。",
    flavor: "「我们不是不想干活，我们是想活着下班。」——工人代表的话",
    eraMin: 3,
    eraMax: 6,
    weight: 12,
    tags: ["strike", "protest", "industry"],
    repeatable: true,
    cooldownTurns: 16,
    choices: [
      ch("accept", "接受要求", "缩短轮班，公开死亡率，赔偿家属", "产能掉了两成，事故率掉了六成。名单公开那天，广场上有人哭，也有人终于放声大骂。", {
        stability: 5,
        resources: { minerals: -100 },
        capital: -4,
        influence: { reform: 1.6, unity: 1.2 },
      }),
      ch("force", "强行复工", "派守卫驱散，恢复生产", "工厂重新开工。名字被涂在车间墙上，每天夜里都有人偷偷把它描深一点。", {
        stability: -5,
        capital: 3,
        resources: { minerals: 100 },
        influence: { strike: 1.6, protest: 1.5 },
      }, { risk: "会积累长期仇恨" }),
      ch("deal", "谈判折中", "先恢复生产，三个月内给出方案", "工人接受了折中。三个月后，方案只兑现了一半，但至少没有人再被机器吞掉手指。", {
        stability: 1,
        capital: -2,
        resources: { minerals: 60 },
        influence: { reform: 1.2, protest: 1.1 },
      }),
    ],
    followUps: [fu("pol_general_ambition", 3, 2), fu("soc_generation_gap", 2, 2), fu("ind_power_cut", 2, 3)],
  },
  {
    id: "ind_scrap_windfall",
    title: "废料横财",
    subtitle: "上一代的工厂",
    category: "industry",
    illustration: "events/ind_scrap_windfall.jpg",
    short: "旧工业废墟下，挖出一批尚未锈透的合金件。",
    body:
      "旧战场般的工业废墟下，挖出一批尚未锈透的合金件。它们来自上一个文明周期被掩埋的工厂，硬度远超现在任何冶炼工艺。工人们把它们拆下来，做成新的齿轮、犁头和水泵叶轮。有人主张全部熔掉重铸，有人主张原样保留，研究那套失传的工艺。废料商人则在城外排起了长队。",
    flavor: "「前人留下的不是遗产，是别人用完的半句话。」——老工匠的叹息",
    eraMin: 3,
    eraMax: 4,
    weight: 10,
    tags: ["industry", "hope", "luck"],
    repeatable: false,
    choices: [
      ch("melt", "熔掉重铸", "全部化为原料，先解决眼前的短缺", "新犁头赶上了春耕，新水泵让两座枯井复活。那套失传的工艺，也随着炉火一起没了。", {
        resources: { metals: 160, minerals: 120 },
        stability: 3,
        influence: { industry: 1.4 },
      }, {
        risk: "失传工艺将永远无法复原",
        /* v1.9.4：用未来的技术上限，换眼前的金属。 */
        politicsBuff: {
          id: "lost_craft",
          label: "工艺断代",
          tone: "loss",
          years: 30,
          effects: { research: 0.9 },
        },
      }),
      ch("reverse", "逆向研究", "保留样品，组织工匠拆解推演", "工匠们复制出了第一个零件，精度只有原件一半。但这已经是文明自己的工艺了。", {
        science: 260,
        resources: { metals: -60 },
        stability: 1,
        influence: { science: 1.4, discovery: 1.2 },
      }),
      ch("sell", "卖给商队", "换成粮食和药品，换掉眼前的困难", "商队带来了三车粮和一车药。第二年的春天，废料场只剩一片翻乱的泥地。", {
        resources: { food: 160, water: 80 },
        capital: 4,
        stability: 1,
        influence: { industry: 1.2, corruption: 1.1 },
      }),
    ],
    followUps: [fu("ind_fusion_test", 3, 2), fu("ind_power_cut", 2, 2), fu("spc_orbital_elevator", 1, 3)],
  },
  {
    id: "ind_fusion_test",
    title: "聚变点火",
    subtitle: "安静的三秒",
    category: "industry",
    illustration: "events/ind_fusion_test.jpg",
    short: "第一座聚变实验堆在黎明前点火成功，整座城安静了三秒。",
    body:
      "第一座聚变实验堆在黎明前点火成功。控制室的读数稳定了整整三秒，然后欢呼声才炸开。这三秒里烧掉了文明二十八年的积累，也第一次让人类看见了一种几乎无限的能源。工程师们拥抱在一起，老所长却盯着墙上的一行红字：燃料循环还需要三个关键突破。窗外，第一缕阳光正照在实验堆的灰色外壳上。",
    flavor: "「太阳烧了一辈子，我们才学会点第一根火柴。」——聚变项目组的老所长",
    eraMin: 5,
    eraMax: 6,
    weight: 9,
    tags: ["industry", "hope", "science"],
    repeatable: false,
    choices: [
      ch("push", "全面推进", "把聚变列为最高优先级，倾尽资源", "五年后，第一座商用堆并网。电费降到几乎为零的那天，矿场的灯亮了整夜。", {
        resources: { energy: 200, metals: -120, minerals: -140 },
        stability: 4,
        flags: ["fusion_online"],
        influence: { industry: 1.6, hope: 1.5 },
      }, { risk: "资源被抽干，短期民生紧张" }),
      ch("steady", "稳妥迭代", "只扩实验堆，商用化再等十年", "十年里，实验堆又点火了四十三次，失败九次、爆炸一次。走得很慢，但每一步都踩实了。", {
        science: 400,
        resources: { energy: -100 },
        stability: 2,
        influence: { science: 1.5 },
      }),
      ch("military", "优先军工", "先给军方供电，保证防御系统", "防御系统覆盖了全城，民用电力却依旧紧张。广场上的灯一半亮着，一半被人为关掉。", {
        resources: { energy: 120 },
        stability: -2,
        capital: -4,
        influence: { military: 1.5, protest: 1.2 },
      }),
    ],
    followUps: [fu("env_tidal_heating", 2, 3), fu("spc_generation_ship", 3, 2), fu("ind_power_cut", 2, 2)],
  },

  // ── 航天（补全）──────────────────────────────────────────────────
  {
    id: "spc_colony_signal",
    title: "殖民地失联",
    subtitle: "三十天静默",
    category: "space",
    illustration: "events/spc_colony_signal.jpg",
    short: "母星之外的第一个殖民地在例行通讯时突然安静。",
    body:
      "母星之外的第一个殖民地在例行通讯时突然安静。它只有两百人，建在一颗潮汐锁定的行星背面，负责开采一种母星上极稀缺的矿石。最后一次传回的日志写着：夜里听见了脚步声，但所有人都睡了。之后是连续三十天的静默。救援船需要十一个月才能抵达，而控制中心每天都在重复同一个问题：还要不要等。",
    flavor: "「广播里没有坏消息，也没有好消息，只有载波。」——深空控制中心值班记录",
    eraMin: 4,
    eraMax: 6,
    weight: 9,
    tags: ["colony", "signal", "fear"],
    repeatable: false,
    choices: [
      ch("rescue", "派救援船", "立刻启程，不管它带回来的是什么", "船在第十一个月抵达。殖民地的灯全灭了，仓库却满着，像有人提前替他们装好了过冬的粮。", {
        resources: { metals: 100, energy: -120 },
        stability: -2,
        science: 200,
        influence: { colony: 1.5, unity: 1.3 },
      }),
      ch("remote", "远程恢复", "尝试用自动程序重启殖民地", "系统重启成功，传回的影像里，实验室的门在无声地开合。没有人。", {
        science: 240,
        stability: -3,
        influence: { mystery: 1.5, signal: 1.2 },
      }),
      ch("abandon", "放弃殖民地", "把它从星图上抹掉，保住母星的资源", "两百个名字从星图上消失。有人在地面私下刻了一块无名碑，碑上什么都没写。", {
        stability: 2,
        capital: 2,
        populationPct: -0.003,
        influence: { tradition: 1.3, fear: 1.2 },
      }, { risk: "会被记为文明的污点" }),
    ],
    followUps: [fu("mys_dead_signal", 3, 2), fu("pol_city_referendum", 2, 2), fu("spc_engine_rumor", 2, 3)],
  },
  {
    id: "spc_meteor_swarm",
    title: "流星群",
    subtitle: "半年的落石",
    category: "space",
    illustration: "events/spc_meteor_swarm.jpg",
    short: "探测器发现一片正在靠近的流星群，规模足以在半年内持续落石。",
    body:
      "探测器发现一片正在靠近的流星群。它不大，却足以在未来半年里让母星持续落石。防御系统能击碎其中一部分，剩下的会落进无人区还是城里，要看风向和概率。航天港提出一个方案：用飞船撞偏整群小行星的轨道。预算相当于文明三年的粮食。航天港的负责人只说：这不是一笔划算的买卖，是一道必答题。",
    flavor: "「天上掉下来的东西，讲道理是没用的。」——航天港的工程师",
    eraMin: 4,
    eraMax: 6,
    weight: 10,
    tags: ["meteor", "space", "fear"],
    repeatable: false,
    choices: [
      ch("deflect", "撞偏轨道", "集中航天力量，一次改变整群轨迹", "飞船在最后时刻撞上最大的一块。流星群偏移了三度，三年后，只有零星几块落进荒原。", {
        resources: { metals: -120, energy: -140 },
        stability: 3,
        flags: ["meteor_deflected"],
        influence: { space: 1.6, meteor: 1.3 },
      }),
      ch("intercept", "地面防御", "在重点城市部署拦截网", "拦截网挡下了大半，城里下了三夜的石头雨。屋顶修了两年，但没有人死。", {
        resources: { metals: -100, minerals: -120 },
        stability: 2,
        influence: { meteor: 1.4, order: 1.2 },
      }),
      ch("evacuate", "疏散人口", "把人口迁进地下，放弃地表半年", "半年后，地表一片新坑。地下的粮食吃完了，人们学会了在黑暗中数日子。", {
        populationPct: -0.008,
        resources: { food: -160 },
        stability: -2,
        influence: { underground: 1.3, fear: 1.2 },
      }),
    ],
    followUps: [fu("haz_meteor_shower", 4, 1), fu("spc_orbit_debris", 2, 2), fu("env_dust_storm", 2, 2)],
  },
  {
    id: "spc_engine_rumor",
    title: "行星发动机传闻",
    subtitle: "十卷蓝图",
    category: "space",
    illustration: "events/spc_engine_rumor.jpg",
    short: "工程院流出一份蓝图：在母星上建造能推动整颗行星的发动机。",
    body:
      "工程院流出一份蓝图：在母星上建造能推动整颗行星的发动机。蓝图分十卷，最后一卷只画了一条弧线，标注着文明存续的最低成本。传言说，发动机一旦启动，母星的四季、潮汐与地轴都会改变，沿海的城要全部迁移。议事棚否认这份蓝图存在，工程院门口的守卫却换了三班。",
    flavor: "「有些问题不能用嘴回答，只能用地基回答。」——工程院门口的涂鸦",
    eraMin: 5,
    eraMax: 6,
    weight: 9,
    tags: ["engine", "space", "fear"],
    repeatable: false,
    choices: [
      ch("secret", "秘密立项", "不公开讨论，先把最难的部件做出来", "第一批喷口在荒漠里合龙。没有人知道它会不会启动，但每个参与的人都清楚自己造了什么。", {
        resources: { metals: -140, minerals: -160 },
        capital: -5,
        science: 220,
        flags: ["engine_project"],
        influence: { engine: 1.7, fear: 1.2 },
      }, { risk: "财政与民意风险" }),
      ch("hearing", "公开听证", "让全民知道代价，投票决定", "听证会持续了两个月。投票结果是：先别启动，但别停工。", {
        capital: 4,
        stability: -2,
        resources: { metals: -80 },
        influence: { reform: 1.3, unity: 1.2 },
      }),
      ch("destroy", "销毁蓝图", "把方案封存，宣布永远不会启动", "蓝图被封进地下。可工程师们后来发现，所有人都记住了一部分——没有人需要用图纸。", {
        stability: 3,
        science: -100,
        influence: { tradition: 1.4, engine: 1.2 },
      }),
    ],
    followUps: [fu("spc_generation_ship", 3, 2), fu("pol_city_referendum", 2, 2), fu("env_tidal_heating", 2, 3)],
  },

  // ── 神秘（补全）──────────────────────────────────────────────────
  {
    id: "mys_three_body_dream",
    title: "三体之梦",
    subtitle: "全城同一张图",
    category: "mystery",
    illustration: "events/mys_three_body_dream.jpg",
    short: "全城居民在同一夜梦见三颗太阳的完整轨道，醒来后画出同一张图。",
    body:
      "全城居民在同一夜梦见三颗太阳。梦里，它们不是天上的光点，而是三个有重量、有脾气的实体，在虚空中彼此拉扯、追赶、甩开，最后一起坠向一个看不见的深渊。第二天，上千人画出了同一张图：三条交错的曲线，中心是一颗小小的白点。学园把这些画收起来，发现它们拼在一起，就是一张完整的长期轨道预测图。",
    flavor: "「梦是不会撒谎的，它只是用我们不懂的语言说真话。」——学园长老",
    eraMin: 2,
    eraMax: 6,
    weight: 11,
    tags: ["anomaly", "mystery", "fear"],
    repeatable: false,
    choices: [
      ch("collect", "研究梦境", "组织画图者，系统整理这些图像", "三千张图拼出一部编年史：原来母星曾经有过不止一次文明。每一段曲线的终点，都写着一次灭绝。", {
        science: 340,
        stability: -3,
        influence: { mystery: 1.7, discovery: 1.3 },
      }),
      ch("faith", "宣布为神谕", "把梦作为新的信仰，组织集体仪式", "广场上每晚都有人一起做梦。梦没有再来，但人们不再害怕，因为他们相信有人替他们看着天空。", {
        stability: 5,
        capital: -4,
        influence: { cult: 1.6, hope: 1.2 },
      }),
      ch("deny", "禁止讨论", "由官方宣布这是集体癔症", "讨论被压了下去。可学园的档案室里，那张拼好的图被人用炭笔描了又描。", {
        stability: 2,
        science: -120,
        influence: { order: 1.3, mystery: 1.2 },
      }),
    ],
    followUps: [fu("mys_fifth_column", 3, 2), fu("mys_dead_signal", 2, 2), fu("sci_star_anomaly", 2, 3)],
  },
  {
    id: "mys_fifth_column",
    title: "第五纵队",
    subtitle: "门缝里的三下",
    category: "mystery",
    illustration: "events/mys_fifth_column.jpg",
    short: "一个地下组织声称，三颗太阳中有一颗是他们的眼，人类应停止一切观测。",
    body:
      "一个地下组织开始出现在每一座城邦：他们不发传单，只在夜里敲三下门，把一句话留在门缝里——三颗太阳中有一颗是他们的眼睛，你们越看它，它越知道你们在哪。起初没人当真，可几个观测站相继失火，守夜人失踪。学园说这是无稽之谈，行政官说这是敌人，而普通人在门口多放了一盏灯。",
    flavor: "「他们不一定是对的，但他们确实知道一些我们不知道的事。」——学园密档",
    eraMin: 3,
    eraMax: 6,
    weight: 9,
    tags: ["protest", "mystery", "fear"],
    repeatable: false,
    choices: [
      ch("hunt", "搜捕组织", "全城清查，悬赏线索", "抓到了三十七个人，其中有五名观测者。审讯记录里写着同一句话：我们只是想活下去。", {
        stability: -2,
        capital: 4,
        science: -100,
        populationPct: -0.003,
        influence: { protest: 1.5, order: 1.3 },
      }),
      ch("debate", "公开辩论", "让学园与组织首领公开对质", "组织首领在辩论中说了一整夜的星图细节，学园的先生们出了一身冷汗：他知道的比我们记录得还多。", {
        science: 200,
        stability: -2,
        capital: 3,
        influence: { mystery: 1.6, science: 1.2 },
      }),
      ch("care", "改善观测者待遇", "提高守夜津贴，增设轮岗与疗养", "失踪案停了。门缝里的纸条也停了，只在最后一次留下三个字：算你们狠。", {
        stability: 3,
        capital: -3,
        science: 120,
        influence: { order: 1.2, hope: 1.2 },
      }),
    ],
    followUps: [fu("pol_city_referendum", 3, 2), fu("mys_dead_signal", 3, 2), fu("soc_generation_gap", 2, 3)],
  },
  {
    id: "mys_frozen_astronomer",
    title: "冰冻的观星者",
    subtitle: "冰川里的坐姿",
    category: "mystery",
    illustration: "events/mys_frozen_astronomer.jpg",
    short: "冰川深处挖出一具保持坐姿的观星者，身边星图仍清晰可读。",
    body:
      "冰川深处挖出一具保持坐姿的观星者。他被冻了不知多少年，皮肤像皮革，眼睛却睁着，仿佛还在看什么。他身边的石板上刻着一幅星图，三颗太阳的位置与今天只有细微差别。最令人不安的是石板边缘的一行小字，用的是和现在观星台几乎一样的记号法。没有人敢先开口，仿佛一说话就会惊动他。",
    flavor: "「他坐到最后一刻，说明他相信有人会来找他。」——考古队长的话",
    eraMin: 1,
    eraMax: 3,
    weight: 10,
    tags: ["mystery", "archive", "ruin"],
    repeatable: false,
    choices: [
      ch("research", "带回研究", "把遗骸与石板运回学园", "学园用了一年才确认：这幅星图记录的是上一次文明的最后一年。他们的轨迹，和我们的几乎重合。", {
        science: 280,
        stability: -1,
        influence: { archive: 1.6, mystery: 1.4 },
      }),
      ch("bury", "原地安葬", "按旧俗把他葬在冰川，把星图拓下来", "葬礼很简单。拓片被裱在观星台上方，年轻观测者每天进出门都会看它一眼。", {
        stability: 4,
        science: 160,
        influence: { tradition: 1.4, hope: 1.2 },
      }),
      ch("show", "公开遗骸", "让所有人来看，告诉他们这是谁", "冰川前挤满了人。有人跪下，有人哭了，也有人开始问：我们会不会也变成这样。", {
        stability: -3,
        capital: 3,
        science: 120,
        influence: { fear: 1.5, unity: 1.2 },
      }),
    ],
    followUps: [fu("sci_lost_archives", 3, 2), fu("mys_listening_stars", 3, 2), fu("soc_dehydrated_cult", 2, 3)],
  },

  // ── 灾害（补全）──────────────────────────────────────────────────
  {
    id: "haz_cold_wave",
    title: "寒潮",
    subtitle: "两天四十度",
    category: "hazard",
    illustration: "events/haz_cold_wave.jpg",
    short: "气温在两天里掉了四十度，河水冻到可以直接走人。",
    body:
      "气温在两天里掉了四十度。河水冻到可以直接走人，麦苗在土里冻成黑线，取暖的柴薪在第三个夜晚耗尽。老人和孩子最先倒下，牲畜成群冻死在栏里。观星者说，这是三颗太阳互相远离的时刻到了；长老们把最后一批干草盖在井口上，好让明天的水还能取。城里静得能听见冰层开裂的声音。",
    flavor: "「冷不是慢慢来的，它是一下子把人按住的。」——守夜人的记录",
    eraMin: 1,
    eraMax: 6,
    weight: 13,
    tags: ["cold", "famine", "fear"],
    repeatable: true,
    cooldownTurns: 13,
    choices: [
      ch("gather", "集中取暖", "把所有人集中到议事棚和地窖，分火堆过夜", "火堆一共烧了十一天。人们挤在一起，靠体温和故事撑到了第一缕阳光。", {
        resources: { food: -140, minerals: -80 },
        stability: 6,
        influence: { cold: 1.5, unity: 1.3 },
      }),
      ch("wood", "分散挖柴", "派人去更远的林子砍柴，冒着风雪", "柴砍回来了，也冻死了九个力气最大的人。第二年的伐木队再没有走那么远。", {
        resources: { minerals: 100, food: -100 },
        populationPct: -0.012,
        stability: -2,
        influence: { cold: 1.4, fear: 1.2 },
      }, { risk: "会冻死劳力" }),
      ch("slaughter", "猎杀牲畜", "宰掉所有能宰的牲畜，保人", "牲栏空了，孩子喝上了肉汤。春天来临时，再没有一头能耕地的牛。", {
        resources: { food: 180 },
        populationPct: -0.004,
        stability: 1,
        influence: { famine: 1.3, cold: 1.2 },
      }, {
        risk: "失去畜力，多年内工程变慢",
        /* v1.9.4：吃掉的是耕牛，也是未来十几年的建造速度。 */
        politicsBuff: {
          id: "no_draft_animals",
          label: "畜力断绝",
          tone: "loss",
          years: 25,
          effects: { construction: 0.85 },
        },
      }),
    ],
    followUps: [fu("soc_underground_city", 3, 2), fu("ind_power_cut", 2, 2), fu("env_long_night", 2, 3)],
  },
  {
    id: "haz_fire",
    title: "大火",
    subtitle: "风把火舌甩过屋顶",
    category: "hazard",
    illustration: "events/haz_fire.jpg",
    short: "粮仓在深夜起火，风把火舌甩到了半座城的屋顶上。",
    body:
      "粮仓在深夜起火，风把火舌甩到了半座城的屋顶上。人们提着水桶从井边排成长龙，水泼上去，火只是矮了一截又窜起来。有人说是有人纵火，有人说是陈粮自燃在闷热的夜里。天亮前，烧毁的不只是粮食，还有整条老街和三个孩子的名字。议事棚要求追查，可被烧掉的仓库账册本身就什么都没剩下。",
    flavor: "「火是唯一一种越扑越显得自己无力的东西。」——救灾队长的话",
    eraMin: 2,
    eraMax: 4,
    weight: 12,
    tags: ["fire", "ruin", "fear"],
    repeatable: true,
    cooldownTurns: 15,
    choices: [
      ch("firebreak", "全力扑救", "拆掉上风口的房屋造隔离带", "火在隔离带前停下，老街没了，新城保住了。被拆屋的人家后来分到了双倍的宅基地。", {
        resources: { food: -160, minerals: -100 },
        stability: 3,
        populationPct: -0.005,
        influence: { fire: 1.4, unity: 1.2 },
      }),
      ch("granary", "先救粮仓", "所有水先泼向粮仓，民房暂缓", "粮仓保住了，两条街烧成焦土。后来的冬天没有人饿死，但没有人再提那晚的火。", {
        resources: { food: 100, minerals: -80 },
        populationPct: -0.01,
        stability: -3,
        influence: { fire: 1.5, protest: 1.3 },
      }, { risk: "会牺牲居民区" }),
      ch("investigate", "追查纵火者", "封城彻查，悬赏线索", "查出是粮仓管理员为了掩盖亏空放的火。他被吊在烧毁的仓门前，风把绳索吹得咯吱响。", {
        capital: -3,
        stability: 2,
        populationPct: -0.003,
        influence: { corruption: 1.3, order: 1.2 },
      }),
    ],
    followUps: [fu("ind_factory_strike", 2, 2), fu("ind_power_cut", 2, 2), fu("pol_ration_debate", 2, 3)],
  },
  {
    id: "haz_radiation_belt",
    title: "辐射带",
    subtitle: "淡紫色的天空",
    category: "hazard",
    illustration: "events/haz_radiation_belt.jpg",
    short: "母星穿进一片强辐射带，裸露三个回合会让所有电子设备报废。",
    body:
      "母星穿过一片强辐射带，裸露三个回合就会让所有电子设备报废、让所有表皮的作物枯死。观测台只在预测窗口关闭前六小时发现了它。城里能躲的只有地窖和地下城，而外面还有一半人在田里。行政官要求所有人立即撤离，农业官要求先收完这季粮。天空已经开始泛出那种熟悉的、危险的淡紫色。",
    flavor: "「天空变色的时候，争论就结束了。」——观测台值班员",
    eraMin: 3,
    eraMax: 6,
    weight: 11,
    tags: ["radiation", "plague", "fear"],
    repeatable: true,
    cooldownTurns: 17,
    choices: [
      ch("shelter", "全面避险", "拉响警报，所有人下地窖，放弃田里的一切", "三回合后，地表一片枯黄，但人一个不少。地窖里挤了十一天，有人开始怀疑地面是否还值得回去。", {
        resources: { food: -180 },
        stability: 4,
        populationPct: -0.004,
        influence: { radiation: 1.5, order: 1.3 },
      }),
      ch("harvest", "抢收后撤", "留一半人抢收，一半人先撤", "抢收回来的粮食只够吃两个回合，留下的六个人没能上来。谷仓满了，哀悼的名单也满了。", {
        resources: { food: 120 },
        populationPct: -0.012,
        stability: -3,
        influence: { radiation: 1.4, famine: 1.2 },
      }, { risk: "会牺牲留守者" }),
      ch("shield", "屏蔽加固", "用金属板覆盖关键建筑，人躲在下面", "关键设施保住了大半，辐射最猛的那一夜，金属板烫得能煎鸡蛋。没有人再敢说这只是一次偶然。", {
        resources: { metals: -100, minerals: -80 },
        stability: 2,
        science: 160,
        influence: { radiation: 1.3, industry: 1.2 },
      }, { requirements: { minEra: 3 } }),
    ],
    followUps: [fu("sci_gene_lab_leak", 3, 2), fu("env_flux_surge", 3, 2), fu("ind_power_cut", 2, 3)],
  },
];

/**
 * 单次事件效果的硬上限（与文档一致）。
 * 定义层在放大效果时就按这组上限夹取，保证「声明值 = 实际可落地值」。
 */
export const EVENT_EFFECT_CAPS = {
  /** 人口变化占当前人口比例上限。 */
  populationPct: 0.1,
  /** 稳定度绝对变化上限。 */
  stability: 18,
  /** 政治资本绝对变化上限。 */
  capital: 20,
  /** 单种资源变化占其基础库存容量的比例上限。 */
  resourcePct: 0.12,
  /** 部门关系单次变化上限。 */
  relation: 30,
  /** 灾害压力单次变化上限。 */
  hazardStress: 28,
} as const;

/**
 * v1.9.2：事件收益与代价同时放大。
 *
 * 在定义表加载后统一按 EVENT_EFFECT_SCALE 放大数值型效果，这样
 * `forecastEventEffects`、`applyEventEffects` 与区间随机结算读到的都是同一份数字，
 * 不会出现「预览很小、实际很疼」的偏差。放大后仍夹在 EVENT_EFFECT_CAPS 内，
 * 避免声明值超过落地上限导致「写了但没生效」。`influence` / `flags` / 政治 buff
 * 的乘数属于概率与长期系数，不在这里放大。
 */
function scaleEventEffects(effects: EventEffects): EventEffects {
  const k: number = EVENT_EFFECT_SCALE;
  if (!Number.isFinite(k) || k <= 0) return effects;
  if (effects.resources) {
    for (const id of Object.keys(effects.resources) as (keyof typeof effects.resources)[]) {
      const value = effects.resources[id];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const cap = Math.max(1, BASE_RESOURCE_CAPACITY[id as keyof typeof BASE_RESOURCE_CAPACITY] * EVENT_EFFECT_CAPS.resourcePct);
      if (Math.abs(value) >= cap) continue;
      effects.resources[id] = Math.sign(value) * Math.min(cap, Math.round(Math.abs(value) * k));
    }
  }
  const scaled = (value: number | undefined, hi: number, step = 100): number | undefined => {
    if (value == null || !Number.isFinite(value)) return value;
    return clamp(Math.round(value * k * step) / step, -hi, hi);
  };
  if (effects.stability != null) effects.stability = scaled(effects.stability, EVENT_EFFECT_CAPS.stability);
  if (effects.population != null) effects.population = scaled(effects.population, 2000 * EVENT_EFFECT_CAPS.populationPct);
  if (effects.populationPct != null) effects.populationPct = scaled(effects.populationPct, EVENT_EFFECT_CAPS.populationPct, 10000);
  if (effects.science != null) effects.science = scaled(effects.science, Number.POSITIVE_INFINITY);
  if (effects.capital != null) effects.capital = scaled(effects.capital, EVENT_EFFECT_CAPS.capital);
  if (effects.hazardStress != null) effects.hazardStress = scaled(effects.hazardStress, EVENT_EFFECT_CAPS.hazardStress);
  if (effects.relation && Number.isFinite(effects.relation.delta)) {
    effects.relation.delta = clamp(Math.round(effects.relation.delta * k), -EVENT_EFFECT_CAPS.relation, EVENT_EFFECT_CAPS.relation);
  }
  return effects;
}

for (const def of EVENT_DEFS) {
  for (const choice of def.choices) scaleEventEffects(choice.effects);
}

/** id → 定义索引。 */
export const EVENT_DEF_MAP: Record<string, GameEventDef> = Object.fromEntries(
  EVENT_DEFS.map((def) => [def.id, def]),
);
/** 依据 id 取事件定义；未知 id 返回 null。 */
export function getEventDef(id: string): GameEventDef | null {
  return EVENT_DEF_MAP[id] ?? null;
}

/** 按类别筛选事件（UI 分类浏览 / 测试用）。 */
export function eventsByCategory(category: EventCategory): GameEventDef[] {
  return EVENT_DEFS.filter((def) => def.category === category);
}

/** 指定时代可出场（仅按 era 区间，不含其它条件）的事件。 */
export function eventsForEra(era: number): GameEventDef[] {
  const value = Math.max(1, Math.min(5, Math.floor(era)));
  return EVENT_DEFS.filter((def) => value >= def.eraMin && value <= def.eraMax);
}
