/**
 * 政治事件池：与随机事件独立，每 30 年（随机事件的 2 倍间隔）抽取一次。
 * 效果以长期 buff 为主（stability / research / construction），不直接给资源。
 */
import type { GameEventDef } from "../core/types";

export const POLITICS_EVENT_TAG = "politics";

export const POLITICS_EVENT_DEFS: GameEventDef[] = [
  {
    id: "pol_cabinet_shuffle",
    title: "内阁改组",
    subtitle: "六部门部长的座次重新洗牌",
    category: "society",
    illustration: "events/court.jpg",
    short: "联合政府内部要求重新分配席位，旧班底被指责反应迟钝。",
    body: "六个部门的部长在同一张长桌前坐了两个小时，没有人先开口。最终行政部长把名单推到桌子中央：要么换人，要么换制度。",
    eraMin: 1,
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
    eraMin: 2,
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
    eraMin: 2,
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
];

/** 按 seed + 届次确定性抽一条政治事件。 */
export function pickPoliticsEvent(seed: string, ordinal: number): GameEventDef {
  const text = seed + "|politics|" + ordinal;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % POLITICS_EVENT_DEFS.length;
  return POLITICS_EVENT_DEFS[index];
}

/** 政治事件间隔（年）：随机事件 15 年的 2 倍。 */
export const POLITICS_EVENT_INTERVAL_YEARS = 30;
