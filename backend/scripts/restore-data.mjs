// Restore into an EMPTY isolated local database, never overwrite live records.
export async function restoreData(db, backup, actor, { commit = false } = {}) {
  const s = backup?.state;
  if (
    backup?.version !== 2 ||
    !s ||
    !["members", "weeks", "observations", "blacklist", "audit"].every((k) =>
      Array.isArray(s[k]),
    )
  )
    throw Error("Expected version 2 reviewed backup with state arrays.");
  await db.query("begin");
  try {
    for (const table of [
      "guild_members",
      "guild_weeks",
      "guild_observations",
      "guild_blacklist",
      "guild_member_history",
      "guild_placements",
      "guild_rules",
      "guild_audit",
    ]) {
      await db.query(`lock table public.${table} in exclusive mode`);
      if (
        Number(
          (await db.query(`select count(*) as n from public.${table}`)).rows[0]
            .n,
        ) > 0
      )
        throw Error("Restore target must be empty: " + table);
    }
    if (
      !(
        await db.query(
          "select 1 from operators where user_id=$1 and active and role='admin'",
          [actor],
        )
      ).rows.length
    )
      throw Error("Existing local admin required.");
    for (const m of s.members)
      await db.query(
        "insert into guild_members(id,name,guild,active) values($1,$2,$3,$4)",
        [m.id, m.name, m.guild, m.active],
      );
    for (const w of s.weeks)
      await db.query(
        "insert into guild_weeks(id,label,start_at,end_at,windows) values($1,$2,$3,$4,$5)",
        [w.id, w.label, w.start, w.end, JSON.stringify(w.windows ?? {})],
      );
    for (const o of s.observations)
      await db.query(
        "insert into guild_observations(id,member_id,week_id,metric,value,status,observed_at,guild,invalid,source,registered_at,time_basis,image_hash,raw_values) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)",
        [
          o.id,
          o.memberId,
          o.weekId,
          o.metric,
          o.value,
          o.status,
          o.observedAt,
          o.guild,
          o.invalid,
          o.source,
          o.registeredAt ?? o.observedAt,
          o.timeBasis ?? "registered",
          o.imageHash ?? "",
          JSON.stringify(o.raw ?? null),
        ],
      );
    for (const h of s.history ?? [])
      await db.query(
        "insert into guild_member_history(member_id,name,guild,active,at,actor) values($1,$2,$3,$4,$5,$6)",
        [h.memberId, h.name, h.guild, h.active, h.at, actor],
      );
    for (const b of s.blacklist)
      await db.query(
        "insert into guild_blacklist(id,name,reason,active,source,category,reference_date) values($1,$2,$3,$4,$5,$6,$7)",
        [
          b.id,
          b.name,
          b.reason,
          b.active,
          b.source ?? "",
          b.category ?? "미분류",
          b.date ?? "",
        ],
      );
    for (const r of s.rules ?? [])
      await db.query(
        "insert into guild_rules(version,effective,capacity,actor) values($1,$2,$3,$4)",
        [r.version, r.effective, r.capacity, actor],
      );
    for (const p of s.placements ?? [])
      await db.query(
        "insert into guild_placements(id,at,actor,author_label,from_date,to_date,rule,choices,done,evidence) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          p.id,
          p.at,
          actor,
          p.actor ?? "이관 원본",
          p.from,
          p.to,
          p.rule,
          JSON.stringify(p.choices),
          JSON.stringify(p.done),
          JSON.stringify(p.evidence),
        ],
      );
    for (const a of s.audit)
      await db.query(
        "insert into guild_audit(id,actor,at,kind,detail) values($1,$2,$3,$4,$5)",
        [
          a.id,
          actor,
          a.at,
          a.kind,
          JSON.stringify({ originalActor: a.actor, originalDetail: a.detail }),
        ],
      );
    await db.query(
      "insert into guild_audit(actor,kind,detail) values($1,'restore',$2)",
      [
        actor,
        JSON.stringify({
          exportedAt: backup.exportedAt ?? null,
          counts: {
            members: s.members.length,
            observations: s.observations.length,
          },
          note: "검수 백업 복구 / 기존 작성자는 originalActor로 보존",
        }),
      ],
    );
    await db.query(commit ? "commit" : "rollback");
    return {
      members: s.members.length,
      observations: s.observations.length,
      committed: commit,
    };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
