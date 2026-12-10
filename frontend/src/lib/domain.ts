export type Guild = "지존" | "좀쓴" | "꿀떡";
export type Metric =
  "power" | "raid" | "war" | "boss" | "training" | "wanted";
export type Status = "participated" | "absent" | "unknown" | "not_open";
export type Member = {
  id: string;
  name: string;
  guild: Guild;
  active: boolean;
};
export type Week = {
  id: string;
  label: string;
  start: string;
  end: string;
  windows?: Partial<Record<Metric, { start: string; end: string }>>;
};
export type Observation = {
  id: string;
  memberId: string;
  weekId: string;
  metric: Metric;
  value: string | null;
  status: Status;
  observedAt: string;
  guild: Guild;
  invalid: boolean;
  source: string;
  registeredAt?: string;
  timeBasis?: string;
  imageHash?: string;
  raw?: Record<string, unknown>;
};
export type History = {
  kind?: "initial" | "change";
  memberId: string;
  name: string;
  guild: Guild;
  active: boolean;
  at: string;
};
export type Placement = {
  actor?: string;
  id: string;
  at: string;
  from: string;
  to: string;
  rule: string;
  choices: { memberId: string; target: string; reason: string }[];
  done: string[];
  evidence: unknown;
};
export type Blacklist = {
  source?: string;
  category?: string;
  id: string;
  name: string;
  reason: string;
  date: string;
  active: boolean;
};
export type Audit = {
  id: string;
  at: string;
  actor: string;
  kind: string;
  detail: string;
};
export type State = {
  calendar?: {events: import("./calendar").Event[]; rules: import("./calendar").Rule[]; version:number};
  members: Member[];
  weeks: Week[];
  observations: Observation[];
  blacklist: Blacklist[];
  audit: Audit[];
  rules?: { version: string; effective: string; capacity: number }[];
  history?: History[];
  placements?: Placement[];
  role?: "admin" | "operator";
};
export type Command = {
  kind: string;
  payload: Record<string, unknown>;
  requestId: string;
};
export const metrics: Record<Metric, string> = {
  power: "전투력",
  raid: "토벌점수",
  war: "대항점수",
  boss: "보스 대전",
  training: "수련장",
  wanted: "현상수배",
};
export const statuses: Record<Status, string> = {
  participated: "참여",
  absent: "미참여",
  unknown: "미확인",
  not_open: "준비 중",
};
const units: [string, bigint][] = [
  ["경", 10000000000000000n],
  ["조", 1000000000000n],
  ["억", 100000000n],
  ["만", 10000n],
];
export function parseAmount(raw: string): string {
  const s = raw.replace(/[ ,]/g, "").trim();
  if (/^\d+$/.test(s)) {
    if (s.length > 38) throw Error("숫자는 최대 38자리입니다.");
    return BigInt(s).toString();
  }
  const matches = [...s.matchAll(/(\d+)(경|조|억|만)/g)];
  if (!matches.length || matches.map((m) => m[0]).join("") !== s)
    throw Error("정수 또는 1경 2000조 형식으로 입력하세요.");
  let last = -1,
    total = 0n;
  for (const m of matches) {
    const idx = units.findIndex((u) => u[0] === m[2]);
    if (idx <= last) throw Error("숫자 단위 순서를 확인하세요.");
    last = idx;
    total += BigInt(m[1]) * units[idx][1];
  }
  if (total.toString().length > 38) throw Error("숫자는 최대 38자리입니다.");
  return total.toString();
}
export function amount(value: string | null | undefined): string {
  if (value == null) return "—";
  const n = BigInt(value);
  if (n < 0n) return "−" + amount((-n).toString());
  for (const [label, u] of units)
    if (n >= u) {
      const whole = n / u,
        decimal = ((n % u) * 10n) / u;
      return `${whole.toLocaleString()}${decimal ? "." + decimal : ""}${label}`;
    }
  return n.toLocaleString();
}
export function representative(
  s: State,
  memberId: string,
  weekId: string,
  metric: Metric,
): Observation | undefined {
  const rows = s.observations.filter(
    (o) =>
      !o.invalid &&
      o.memberId === memberId &&
      o.weekId === weekId &&
      o.metric === metric,
  );
  const values = rows.filter(
    (o) => o.status === "participated" && o.value !== null,
  );
  return values.length
    ? values.reduce((a, b) => (BigInt(a.value!) >= BigInt(b.value!) ? a : b))
    : rows.sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
}
// Fixed-point arithmetic: index × 10^6. Never convert raw power to JS Number.
export function index(score?: Observation, power?: Observation): bigint | null {
  if (!score?.value || !power?.value || BigInt(power.value) === 0n) return null;
  return (BigInt(score.value) * 1000000000000n) / BigInt(power.value);
}
export function indexText(n: bigint | null): string {
  if (n === null) return "—";
  const r = (n + 5000n) / 10000n;
  return `${(r / 100n).toLocaleString()}.${String(r % 100n).padStart(2, "0")}`;
}
export function evaluation(s: State, m: Member, w: Week) {
  const power = representative(s, m.id, w.id, "power"),
    raid = representative(s, m.id, w.id, "raid"),
    war = representative(s, m.id, w.id, "war");
  const ri = index(raid, power),
    wi = index(war, power);
  const complete = ri !== null && wi !== null;
  const absent = raid?.status === "absent" || war?.status === "absent";
  const guild = (raid || war || power)?.guild ?? m.guild;
  return {
    member: m,
    power,
    raid,
    war,
    ri,
    wi,
    total: complete ? (ri + wi) / 2n : null,
    absent,
    guild,
    complete,
  };
}
