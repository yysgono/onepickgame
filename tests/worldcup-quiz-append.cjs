// Run with @electric-sql/pglite on NODE_PATH. No application credentials or live data.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');

const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const admin = uuid(1), member = uuid(2), otherAdmin = uuid(3);
const labels = ['Apple - 사과','Banana - 바나나','Grape - 포도','Peach - 복숭아',
  'Mango - 망고','Pear - 배','Melon - 멜론','Cherry - 체리','Plum - 자두'];
function candidate(i) {
  const id = uuid(100+i);
  return {id, name:labels[i], image:'https://example.supabase.co/storage/v1/object/public/candidates/candidates/'+admin+'/'+id+'.webp'};
}
const pool = [0,1,2,3,4].map(candidate); // Mango already exists but was intentionally omitted.
const added = [5,6].map(candidate);
const prompt = {ko:'이 후보의 이름은?',en:'Who is this?'};
const schema = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema opg_internal;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $$;
  create table profiles(id uuid primary key, is_admin boolean);
  create table worldcups(id uuid primary key, owner uuid, creator uuid, deleted_at timestamptz, data jsonb);
  create table quizzes(id uuid primary key, user_id uuid, title text, title_translations jsonb,
    original_language text, source_worldcup_ids text[], deleted_at timestamptz, question_count int,
    updated_at timestamptz default now(), is_published boolean default true);
  create table quiz_questions(id uuid primary key default gen_random_uuid(), quiz_id uuid references quizzes,
    question_type text default 'multiple_choice', question_text text, question_translations jsonb,
    image_url text, audio_url text, options jsonb, options_translations jsonb, correct_index int,
    answers jsonb default '[]', answer_match_options jsonb, explanation text default '',
    explanation_translations jsonb default '{}', source_worldcup_id text, source_candidate_id text,
    auto_choices boolean, sort_order int default 0, unique(quiz_id,sort_order),
    check(question_type='multiple_choice' and jsonb_array_length(options)=4 and correct_index between 0 and 3));
`;

test('worldcup append trigger in an isolated database', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const query = async (sql, args=[]) => (await db.query(sql,args)).rows;
  const asUser = user => query("select set_config('request.jwt.claim.sub',$1,false)",[user || '']);
  await db.exec(schema);
  await query('insert into profiles values ($1,true),($2,false),($3,true)',[admin,member,otherAdmin]);
  let seq = 1000;

  async function fixture({owner=admin, author=owner, linked=true, deletedCup=false, deletedQuiz=false,
      kind='direct', lang='ko', auto=false, both=false}={}) {
    const cup = uuid(seq++), quiz = uuid(seq++);
    await query('insert into worldcups values ($1,$2,$2,$3,$4)',[cup,owner,deletedCup?'2026-12-01':null,JSON.stringify(pool)]);
    await query(`insert into quizzes(id,user_id,title,title_translations,original_language,source_worldcup_ids,deleted_at,question_count)
      values ($1,$2,'과일 이름 맞히기','{"ko":"과일 이름 맞히기","en":"Guess the fruit"}',$3,array[$4],$5,4)`,
      [quiz,author,lang,linked?cup:uuid(99),deletedQuiz?'2026-12-01':null]);
    const options = {};
    for (const code of ['en','ko']) {
      options[code] = pool.slice(0,4).map(({name},i) => {
        if (kind==='country') return ['France','Canada','Japan','Italy'][i];
        if (kind==='year') return String(1990+i);
        return kind==='localized' ? name.split(' - ')[Number(code==='ko')] : name;
      });
    }
    for (let i=0;i<4;i++) {
      const c = pool[i], settings = {source_name:c.name,ignore_case:true,ignore_spaces:true};
      if (both) settings.ox = {mode:'both',correctIndex:0,
        statements:{en:'This is '+options.en[i]+'.',ko:'사진 속 후보는 '+options.ko[i]+'입니다.'}};
      await query(`insert into quiz_questions(quiz_id,question_text,question_translations,image_url,options,
        options_translations,correct_index,answer_match_options,source_worldcup_id,source_candidate_id,auto_choices,sort_order)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$7)`,
        [quiz,prompt[lang],prompt,c.image,JSON.stringify(options[lang]),options,i,settings,cup,c.id,auto]);
    }
    const questions = () => query('select * from quiz_questions where quiz_id=$1 order by sort_order',[quiz]);
    const meta = async () => (await query('select * from quizzes where id=$1',[quiz]))[0];
    const before = await questions(), oldMeta = await meta();
    const update = rows => query('update worldcups set data=$1 where id=$2',[JSON.stringify(rows),cup]);
    async function unchanged(reason) {
      assert.deepEqual(await questions(),before,reason);
      assert.deepEqual(await meta(),oldMeta,reason);
    }
    return {cup,questions,meta,before,update,unchanged};
  }

  const direct = await fixture({auto:true});
  await db.exec('begin;\n'+fs.readFileSync(__dirname+'/../supabase/migrations/20261231232400_append_worldcup_quiz_candidates.sql','utf8')+'\ncommit;');
  await asUser(admin);
  await t.test('no backfill, removal, rename, image edit or reorder touches existing questions', async () => {
    await direct.unchanged('install must not backfill');
    const f = await fixture();
    for (const rows of [pool,[...pool].reverse(),[{...pool[0],name:'Edited',image:candidate(8).image},...pool.slice(1)],pool.slice(1)]) {
      await f.update(rows);
      await f.unchanged('existing questions remain intact');
    }
  });

  await t.test('batch adds only new full labels and retains the original choices and order', async () => {
    await direct.update([...pool,...added]);
    const rows = await direct.questions();
    assert.equal((await direct.meta()).question_count,6);
    assert.deepEqual(rows.slice(0,4),direct.before);
    assert.deepEqual(rows.map(r=>r.sort_order),[0,1,2,3,4,5]);
    for (const [i,row] of rows.slice(4).entries()) {
      const c = added[i];
      assert.equal(row.source_worldcup_id,direct.cup);
      assert.equal(row.source_candidate_id,c.id);
      assert.equal(row.image_url,c.image);
      assert.equal(row.options[row.correct_index],c.name);
      assert.equal(new Set(row.options).size,4);
      assert.equal(row.auto_choices,true);
    }
    await direct.update([...pool,...added].reverse());
    assert.deepEqual(await direct.questions(),rows);
  });

  await t.test('localized labels keep the correct index aligned in Korean, English and O/X', async () => {
    for (const lang of ['ko','en']) {
      const f = await fixture({kind:'localized',lang,both:true});
      await f.update([...pool,...added]);
      const rows = await f.questions();
      assert.equal(rows.length,6,lang);
      assert.equal((await f.meta()).question_count,6);
      assert.deepEqual(rows.slice(0,4),f.before);
      for (const [i,row] of rows.slice(4).entries()) {
        const c = added[i], [en,ko] = c.name.split(' - ');
        assert.equal(row.source_candidate_id,c.id);
        assert.deepEqual(row.options,row.options_translations[lang]);
        const ox = row.answer_match_options.ox;
        assert.equal(ox.mode,'both');
        assert.ok([0,1].includes(ox.correctIndex));
        for (const [code,label] of Object.entries({en,ko})) {
          const choices = row.options_translations[code];
          assert.equal(new Set(choices).size,4);
          assert.equal(choices[row.correct_index],label);
          assert.ok(row.question_translations[code].trim());
          assert.ok(ox.statements[code].trim());
          if (ox.correctIndex===0) assert.ok(ox.statements[code].includes(label));
        }
      }
    }
  });

  await t.test('duplicate source ID, image or name cannot add another question', async () => {
    for (const key of ['id','image','name']) {
      const f = await fixture();
      await f.update([...pool,{...candidate(7),[key]:pool[0][key]}]);
      await f.unchanged(key);
    }
  });

  await t.test('skip unrelated answers, deleted content, non-admin, foreign and unlinked quizzes', async () => {
    for (const config of [{kind:'country'},{kind:'year'},{deletedCup:true},{deletedQuiz:true},
      {owner:member},{author:otherAdmin},{linked:false},{actor:member}]) {
      const f = await fixture(config);
      await asUser(config.actor || config.owner || admin);
      await f.update([...pool,...added]);
      await f.unchanged(JSON.stringify(config));
    }
    await asUser(null);
  });
});
