/**
 * 政治事件池：与随机事件独立，每 30 年（随机事件的 2 倍间隔）抽取一次。
 * 效果以长期 buff 为主（stability / research / construction），不直接堆资源。
 *
 * v1.9.2：按时代分层，避免「原始部落里开内阁会议」这类逻辑错误——
 *  - E1–E2 仰望星空 / 文明曙光：长老、火塘、迁徙、推举首领、水渠、收成抽成；
 *  - E3–E3 蒸汽纪元：内阁、派系、审计、罢工、法案；
 *  - E4+ 电气 / 信息 / 星际：内阁危机、行会请愿、文书官膨胀。
 * 每条事件都有 eraMin / eraMax，pickPoliticsEvent 只在当前时代可出场的池子里抽。
 */
import type { GameEventDef } from "../core/types";

export const POLITICS_EVENT_TAG = "politics";

export const POLITICS_EVENT_DEFS: GameEventDef[] = [
  /* ────────────────────────── E1–E2 部落与城邦 ────────────────────────── */
  {
    id: "pol_elder_circle",
    title: "长老议事",
    subtitle: "火塘边的三种主张",
    category: "society",
    illustration: "events/pol_senate_deadlock.jpg",
    short: "入冬前该由谁来发号施令：跟着长老、跟着猎人，还是各干各的。",
    body: "三块石头被摆在兽皮上，代表三种主张。长子说祖先的路最稳，猎手说他带回来的肉最实，最年轻的那个人什么也没说，只是把三颗星星指给所有人看。火塘里的柴烧得很快，没有人愿意先让步。",
    flavor: "「吵得最凶的那一夜，往往也是决定命运的那一夜。」",
    eraMin: 1,
    eraMax: 2,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "elders_defer",
        label: "依长老之言",
        description: "按旧例与经验行事，人心安定但步子慢。",
        effects: { stability: 2 },
        outcome: "长者的话被刻在木桩上，从此每年冬天都要重念一遍。",
        politicsBuff: {
          id: "elder_rule",
          label: "长者共治",
          tone: "gain",
          years: 30,
          effects: { stability: 0.4, research: 0.98 },
        },
      },
      {
        id: "hunters_lead",
        label: "推猎手为首",
        description: "让带回猎物的人说了算，效率优先。",
        risk: "旧例被打破",
        effects: { stability: -1 },
        outcome: "猎手把骨头串挂在洞口，那成了新的记功方式。",
        politicsBuff: {
          id: "hunter_rule",
          label: "狩猎优先",
          tone: "gain",
          years: 25,
          effects: { construction: 1.08, stability: -0.2 },
        },
      },
    ],
  },
  {
    id: "pol_fire_ration",
    title: "火塘分食",
    subtitle: "柴火只够烧到下一个雨季",
    category: "society",
    illustration: "events/pol_ration_debate.jpg",
    short: "谁家能多分一捆干柴，要在火塘边当场定下来。",
    body: "干柴堆在洞口，数得清一共多少捆。老人说火不能断，猎手说没有火就烤不了肉，抱着孩子的人什么也没说。最后所有人看向掌管火种的那双手，她已经在火塘边坐了一整夜。",
    eraMin: 1,
    eraMax: 2,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "ration_equal",
        label: "按人头均分",
        description: "每户一捆，谁也别多拿。",
        effects: { resources: { food: -60 }, stability: 3 },
        outcome: "柴捆被码得一样高，连最小的孩子都分到一根。",
        politicsBuff: {
          id: "shared_hearth",
          label: "共食之约",
          tone: "gain",
          years: 25,
          effects: { stability: 0.5 },
        },
      },
      {
        id: "ration_weak",
        label: "先顾弱者",
        description: "把柴优先给老人与幼儿，壮劳力自己想办法。",
        effects: { resources: { food: -90 }, populationPct: 0.004 },
        outcome: "那个冬天没有人被抬出去，但也有人冻掉了两根手指。",
        politicsBuff: {
          id: "nurture_first",
          label: "育幼优先",
          tone: "gain",
          years: 20,
          effects: { stability: 0.3, construction: 0.97 },
        },
      },
    ],
  },
  {
    id: "pol_migration_feud",
    title: "迁徙之争",
    subtitle: "往河谷走，还是守着旧营地",
    category: "society",
    illustration: "events/soc_migrant_wave.jpg",
    short: "水位在退，猎物在少，去留要全体表决。",
    body: "探路的人回来说，东边的河谷有鱼也有树，走七天就到。守旧的人指着营地说，这里埋着三代人的骨头。两拨人各自站成一边，中间只隔着一堆快熄灭的炭。",
    eraMin: 1,
    eraMax: 2,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "migrate_go",
        label: "举族东迁",
        description: "放弃旧营地，把资源押在一次长途迁徙上。",
        risk: "迁徙途中有损耗",
        effects: { resources: { food: -100 }, stability: -2, populationPct: -0.006 },
        outcome: "第七天傍晚，队伍看见了水面。有人放下背上的东西就开始哭。",
        politicsBuff: {
          id: "river_settle",
          label: "河谷定居",
          tone: "gain",
          years: 40,
          effects: { construction: 1.1, stability: 0.2 },
        },
      },
      {
        id: "migrate_stay",
        label: "留守旧地",
        description: "不冒险，靠更精细的分配熬过去。",
        effects: { resources: { food: -40 }, stability: 2 },
        outcome: "营地保住了，那年冬天的猎物比往年少了一半。",
        politicsBuff: {
          id: "old_camp",
          label: "守土安民",
          tone: "gain",
          years: 20,
          effects: { stability: 0.4, research: 0.99 },
        },
      },
    ],
  },
  {
    id: "pol_first_chief",
    title: "推举首领",
    subtitle: "第一次有人被称作「那位说了算的人」",
    category: "society",
    illustration: "events/pol_succession_quarrel.jpg",
    short: "部落第一次要选出一个长期说话算数的人，而不是临时领头。",
    body: "从前只有狩猎时才有领头，回来就散了。今年有人在集会上站起来，说我们应该选一个一直说了算的人。话音落下，火塘边安静了很久，久到能听见柴爆开的声音。",
    eraMin: 1,
    eraMax: 2,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "chief_crown",
        label: "推举终身首领",
        description: "用一个人换来的秩序与效率。",
        effects: { stability: 3 },
        outcome: "他被抬到最高的石头上，从此再没有下来过。",
        politicsBuff: {
          id: "chief_rule",
          label: "首领统辖",
          tone: "gain",
          years: 40,
          effects: { construction: 1.08, research: 1.02, stability: -0.2 },
        },
      },
      {
        id: "chief_rotate",
        label: "轮流执政",
        description: "谁也不能长期掌权，代价是每次交接都要吵一场。",
        effects: { stability: -1 },
        outcome: "木牌一年换一次手，部落学会了在争吵里把事办完。",
        politicsBuff: {
          id: "rotating_rule",
          label: "轮值共议",
          tone: "gain",
          years: 30,
          effects: { stability: 0.3, research: 1.04 },
        },
      },
    ],
  },
  {
    id: "pol_water_rights",
    title: "水渠之争",
    subtitle: "上游与下游的田，只能先浇一边",
    category: "society",
    illustration: "events/haz_flood.jpg",
    short: "第一条水渠修好后，上游与下游第一次为水吵起来。",
    body: "水渠把河引进田里，也把两片田连成了一条线。上游的人说水是从他们地里流下去的，下游的人说没有他们挖的那一段，水根本到不了这里。两支队伍各自扛着锄头，站在渠的两头。",
    eraMin: 2,
    eraMax: 3,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "water_upstream",
        label: "上游优先",
        description: "水先灌上游，下游自己挖蓄水池。",
        effects: { stability: -2, resources: { food: 40 } },
        outcome: "上游的田绿得发亮，下游的人整夏都在挖坑。",
        politicsBuff: {
          id: "upstream_claim",
          label: "上游优先",
          tone: "loss",
          years: 20,
          effects: { stability: -0.3, construction: 1.05 },
        },
      },
      {
        id: "water_rotate",
        label: "轮灌制度",
        description: "按日轮换，谁也不占便宜，但要有专人盯着。",
        effects: { stability: 2 },
        outcome: "渠边多了一块刻着日子的木板，从此每天有人来翻它。",
        politicsBuff: {
          id: "water_rotation",
          label: "轮灌之约",
          tone: "gain",
          years: 30,
          effects: { stability: 0.4, research: 1.03 },
        },
      },
    ],
  },
  {
    id: "pol_harvest_tithe",
    title: "收成抽成",
    subtitle: "城邦第一次向所有人收取一份公粮",
    category: "society",
    illustration: "events/soc_harvest_feast.jpg",
    short: "粮仓要有人看守、水渠要有人修，可这笔粮从谁身上出。",
    body: "这是第一次有人提出：把每户收成的十分之一放进公仓。理由很实在——没有公仓，遇到灾年就得饿死一半人。反对的理由也很实在——凭什么是我家的粮。",
    eraMin: 2,
    eraMax: 3,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "tithe_collect",
        label: "按户征粮",
        description: "短期民怨，换来一座真正的公共粮仓。",
        risk: "稳定度下降",
        effects: { resources: { food: -120 }, stability: -3 },
        outcome: "粮仓的门第一次打开时，里面堆得比想象中高。",
        politicsBuff: {
          id: "public_granary",
          label: "公共粮仓",
          tone: "gain",
          years: 40,
          effects: { stability: 0.5, construction: 1.04 },
        },
      },
      {
        id: "tithe_voluntary",
        label: "自愿捐献",
        description: "不强征，靠声望慢慢积。",
        effects: { stability: 1 },
        outcome: "公仓的角落空着，但没有人被拿走一袋粮。",
        politicsBuff: {
          id: "thin_granary",
          label: "薄仓",
          tone: "loss",
          years: 15,
          effects: { stability: 0.1, construction: 0.98 },
        },
      },
    ],
  },

  /* ────────────────────────── E3 蒸汽纪元 ────────────────────────── */
  {
    id: "pol_cabinet_shuffle",
    title: "内阁改组",
    subtitle: "六部门部长的座次重新洗牌",
    category: "society",
    illustration: "events/court.jpg",
    short: "联合政府内部要求重新分配席位，旧班底被指责反应迟钝。",
    body: "六个部门的部长在同一张长桌前坐了两个小时，没有人先开口。最终行政部长把名单推到桌子中央：要么换人，要么换制度。",
    eraMin: 3,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "shuffle_force",
        label: "强推改组",
        description: "一次性更换半数部长，短期震荡，长期效率提升。",
        risk: "稳定度短期下降",
        effects: { stability: -2 },
        outcome: "名单当天生效，走廊里全是抱着纸箱的人。",
        politicsBuff: {
          id: "cabinet_reform",
          label: "内阁改组",
          tone: "gain",
          years: 30,
          effects: { research: 1.06, construction: 1.08 },
        },
      },
      {
        id: "shuffle_hold",
        label: "维持现状",
        description: "不换人，用一次公开承诺换取喘息。",
        effects: { stability: 2 },
        outcome: "部长们保住了位置，也保住了彼此的猜忌。",
        politicsBuff: {
          id: "cabinet_hold",
          label: "内阁稳定",
          tone: "gain",
          years: 20,
          effects: { stability: 0.3 },
        },
      },
    ],
  },
  {
    id: "pol_faction_summit",
    title: "派系峰会",
    subtitle: "三个派系要求一次公开谈判",
    category: "society",
    illustration: "events/council.jpg",
    short: "工程派与科学派在预算分配上彻底撕破脸，行政派被迫出面调停。",
    body: "会议室的灯亮到深夜。桌上只有两样东西：一份被划满红线的预算表，和一壶已经凉透的茶。",
    eraMin: 3,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "summit_deal",
        label: "达成妥协",
        description: "把预算切成三份，谁也不满意，但谁都能接受。",
        effects: { stability: 2 },
        outcome: "三方在文件上签字，字迹都比平时用力。",
        politicsBuff: {
          id: "faction_truce",
          label: "派系休战",
          tone: "gain",
          years: 25,
          effects: { stability: 0.5, construction: 0.98 },
        },
      },
      {
        id: "summit_refuse",
        label: "强硬否决",
        description: "行政派单独拍板，把预算全给工程。",
        risk: "派系满意度下降",
        effects: { stability: -3 },
        outcome: "会议在十分钟内结束，没有人鼓掌。",
        politicsBuff: {
          id: "faction_hardline",
          label: "强硬路线",
          tone: "loss",
          years: 20,
          effects: { construction: 1.1, stability: -0.3 },
        },
      },
    ],
  },
  {
    id: "pol_corruption_probe",
    title: "贪腐调查",
    subtitle: "审计署把账本摊在了灯下",
    category: "society",
    illustration: "events/archive.jpg",
    short: "三名中层官员的采购单据对不上，线索指向某个部长的办公室。",
    body: "审计员把三张单据并排摆放：同样的钢材，三个价格。所有人都知道这意味着什么，也都在等谁先说话。",
    eraMin: 3,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "probe_public",
        label: "公开审理",
        description: "把案子交给公开法庭，短期阵痛，长期清明。",
        effects: { stability: -2 },
        outcome: "庭审持续了六个小时，旁听席一直坐满。",
        politicsBuff: {
          id: "clean_sweep",
          label: "廉政整顿",
          tone: "gain",
          years: 30,
          effects: { research: 1.08, stability: -0.2 },
        },
      },
      {
        id: "probe_internal",
        label: "内部处理",
        description: "悄悄调离当事人，保住面子也保住效率。",
        effects: { stability: 1 },
        outcome: "卷宗被归入另一份编号，从此没人再提起。",
        politicsBuff: {
          id: "quiet_deal",
          label: "内部消化",
          tone: "gain",
          years: 20,
          effects: { construction: 1.06 },
        },
      },
    ],
  },
  {
    id: "pol_labour_strike",
    title: "工人罢工",
    subtitle: "三号工业区的传送带停了",
    category: "society",
    illustration: "events/factory.jpg",
    short: "配给标准连续两个季度没有调整，工人把工具留在了工位上。",
    body: "厂长站在空转的传送带旁，听见的只有自己的脚步声。工会代表在门外，手里拿着一份写满数字的纸。",
    eraMin: 3,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "strike_raise",
        label: "提高配给",
        description: "用更高的食物配给换取复工。",
        effects: { resources: { food: -160 }, stability: 2 },
        outcome: "传送带重新转动，食堂的队伍也更长了。",
        politicsBuff: {
          id: "labour_peace",
          label: "劳资缓和",
          tone: "gain",
          years: 25,
          effects: { stability: 0.4, construction: 0.97 },
        },
      },
      {
        id: "strike_force",
        label: "强制复工",
        description: "以行政命令恢复生产，代价是信任。",
        risk: "稳定度下降",
        effects: { stability: -4 },
        outcome: "机器重新轰鸣，但没人再抬头看监工。",
        politicsBuff: {
          id: "labour_forced",
          label: "强制生产",
          tone: "loss",
          years: 20,
          effects: { construction: 1.15, stability: -0.5 },
        },
      },
    ],
  },
  {
    id: "pol_reform_bill",
    title: "改革法案",
    subtitle: "一份要动所有人奶酪的提案",
    category: "society",
    illustration: "events/library.jpg",
    short: "法案要求把科研与建造的审批权收归联合政府，六部门都不情愿。",
    body: "提案只有十二页，却让六个部门各自准备了三份反驳意见。行政部长把它们叠在一起，厚度超过了提案本身。",
    eraMin: 3,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "reform_pass",
        label: "强行通过",
        description: "用政治资本换取一次彻底的流程改造。",
        effects: { stability: -1 },
        outcome: "法案以微弱多数通过，第二天所有表格都换了新版。",
        politicsBuff: {
          id: "reform_passed",
          label: "流程改革",
          tone: "gain",
          years: 35,
          effects: { research: 1.1, construction: 1.05 },
        },
      },
      {
        id: "reform_hold",
        label: "暂时搁置",
        description: "把法案放回抽屉，换取一段安稳。",
        effects: { stability: 1 },
        outcome: "抽屉合上时发出一声轻响，像是什么东西被按住了。",
        politicsBuff: {
          id: "reform_stalled",
          label: "维持旧制",
          tone: "gain",
          years: 15,
          effects: { stability: 0.2 },
        },
      },
    ],
  },
  {
    id: "pol_guild_charter",
    title: "行会请愿",
    subtitle: "匠人要求把手艺写进章程",
    category: "society",
    illustration: "events/ind_factory_strike.jpg",
    short: "工匠行会带着一份章程上门：谁定价、谁收徒、谁能开炉。",
    body: "章程写在一块打磨过的铜板上，边角还带着锉痕。行会的代表说，这不是要权，只是要一个规矩。行政官看着那块铜板，想的却是此后每一炉钢的成本。",
    eraMin: 3,
    eraMax: 5,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "guild_recognize",
        label: "承认行会",
        description: "把手艺交给匠人自治，换来稳定的产出与更慢的技术扩散。",
        effects: { stability: 2 },
        outcome: "铜板被钉在工坊门口，每个新学徒都要先摸一遍。",
        politicsBuff: {
          id: "guild_autonomy",
          label: "行会自治",
          tone: "gain",
          years: 30,
          effects: { construction: 1.1, research: 0.97, stability: 0.2 },
        },
      },
      {
        id: "guild_absorb",
        label: "收归官营",
        description: "把工坊并入官府体系，效率优先，人心其次。",
        risk: "匠人流失",
        effects: { stability: -2 },
        outcome: "官印盖在铜板上，第二天有三个师傅没来上工。",
        politicsBuff: {
          id: "state_workshop",
          label: "官营工坊",
          tone: "gain",
          years: 25,
          effects: { construction: 1.12, stability: -0.3 },
        },
      },
    ],
  },

  /* ────────────────────────── E4+ 电气与信息纪元 ────────────────────────── */
  {
    id: "pol_cabinet_crisis",
    title: "内阁危机",
    subtitle: "两名部长在同一周递交了辞呈",
    category: "society",
    illustration: "events/study.jpg",
    short: "科研与国防两位部长以「无法共事」为由同时请辞，联合政府出现空缺。",
    body: "两份辞呈的措辞几乎一样，连递交的时间都只差四十分钟。行政部长把它们并排放在桌上，第一次觉得自己老了。",
    eraMin: 4,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "crisis_dissolve",
        label: "解散重选",
        description: "全部部长重新遴选，能力提升但过程漫长。",
        effects: { stability: -2 },
        outcome: "选票箱被抬进大厅时，所有人都在整理自己的领口。",
        politicsBuff: {
          id: "fresh_cabinet",
          label: "新内阁",
          tone: "gain",
          years: 40,
          effects: { research: 1.05, construction: 1.05, stability: 0.2 },
        },
      },
      {
        id: "crisis_keep",
        label: "挽留现任",
        description: "用政治资本把两人按回座位。",
        effects: { stability: 1 },
        outcome: "两人都留下了，但会议室的座位从此隔得更远。",
        politicsBuff: {
          id: "divided_cabinet",
          label: "分裂内阁",
          tone: "loss",
          years: 10,
          effects: { stability: -0.4 },
        },
      },
    ],
  },
  {
    id: "pol_clerk_growth",
    title: "文书官膨胀",
    subtitle: "管文件的人比造机器的人还多",
    category: "society",
    illustration: "events/sci_lost_archives.jpg",
    short: "每个部门都在扩编，只为了审批别的部门递上来的文件。",
    body: "一份关于新建矿场的申请，需要穿过十一个办公室、盖九个章。最慢的一次用了两年。有人算过，如果把这些文书官调去工地，产能能涨两成。",
    eraMin: 4,
    eraMax: 6,
    weight: 1,
    tags: [POLITICS_EVENT_TAG],
    choices: [
      {
        id: "clerk_cut",
        label: "裁撤冗员",
        description: "砍掉一半审批环节，短期混乱，长期顺畅。",
        risk: "稳定度下降",
        effects: { stability: -3 },
        outcome: "那天抱走的纸箱排到了楼下，流程表被重画了三遍。",
        politicsBuff: {
          id: "streamlined",
          label: "精简流程",
          tone: "gain",
          years: 35,
          effects: { construction: 1.1, research: 1.04 },
        },
      },
      {
        id: "clerk_keep",
        label: "维持编制",
        description: "不动人，只要求「提高效率」。",
        effects: { stability: 1 },
        outcome: "文件照旧盖九个章，只是每个章都盖得更快了一点。",
        politicsBuff: {
          id: "paper_patience",
          label: "文书照旧",
          tone: "loss",
          years: 20,
          effects: { construction: 0.97, stability: 0.2 },
        },
      },
    ],
  },
];

/** 当前时代可出场的政治事件（按 eraMin / eraMax 过滤）。 */
export function politicsEventsForEra(era: number): GameEventDef[] {
  const value = Math.max(1, Math.min(6, Math.floor(Number.isFinite(era) ? era : 1)));
  return POLITICS_EVENT_DEFS.filter((def) => value >= def.eraMin && value <= def.eraMax);
}

/**
 * 按 seed + 届次 + 时代确定性抽一条政治事件。
 * 只在当前时代可出场的事件里抽，自动跳过 `excludeId`（避免连续两次同一条）。
 */
export function pickPoliticsEvent(seed: string, ordinal: number, era = 1, excludeId?: string | null): GameEventDef {
  const pool = politicsEventsForEra(era);
  const base = pool.length > 0 ? pool : POLITICS_EVENT_DEFS;
  const list = excludeId && base.length > 1 ? base.filter((def) => def.id !== excludeId) : base;
  const text = seed + "|politics|" + ordinal + "|e" + Math.max(1, Math.floor(era));
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % list.length;
  return list[index];
}

/** 政治事件间隔（年）：随机事件 15 年的 2 倍。 */
export const POLITICS_EVENT_INTERVAL_YEARS = 30;
