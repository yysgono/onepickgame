// Only reviewed pairs from these public games. First entry is preferred for
// new draws. Never merge IDs in the stored roster, results or saved sessions.
const games = [
  {
    cupId: '70e27e0e-1112-4785-b2f6-7aee5f508b0e',
    quizId: '47a73852-cc47-4b84-8539-088aea47df2d',
    pairs: [
      [
        { candidate: '243634b9-1470-4d2a-805d-d0285272fed0', question: 'adc54475-e546-46af-91c5-1f3215643879', label: 'YUNJIN (LE SSERAFIM) - 허윤진' },
        { candidate: '5c65c16d-0d1e-4721-b7bf-08d700f8bd5d', question: '701bf9b9-2a2f-4f4c-b49f-a74bfd1145fd', label: 'HUH YUNJIN (LE SSERAFIM) - 허윤진' },
      ],
      [
        { candidate: '7364417a-bf3c-495e-986a-a168d83199a8', question: 'f6b20fca-4b16-400d-95ea-b12dd5ab5ec3', label: 'MINNIE ((G)I DLE) - 민니' },
        { candidate: '8d6ebd45-72eb-41b7-b314-c52f7cb553b3', question: 'e664095d-5333-426b-be0f-a8556b7792ca', label: 'MINNIE (i dle) - 민니' },
      ],
      [
        { candidate: 'ec8007d1-6dd7-4df0-8add-1d9e9cb5c850', question: 'fb4dfa4b-24be-4369-9d36-4db2fa331f02', label: 'YUQI ((G)I DLE) - 우기' },
        { candidate: 'bef01220-0b68-49e0-bb7a-23e8aed4ff8e', question: '25bbae42-e091-4c12-9c64-b6376e0d3210', label: 'YUQI (i dle) - 우기' },
      ],
    ],
  },
  {
    cupId: '9117e591-dbf2-4145-84ec-9d81c3dd842b',
    quizId: '6ee91fb3-64e4-4b87-8e15-3415cda453de',
    pairs: [
      [
        { candidate: '55142663-caff-4fc8-b075-536be3fb0fb4', question: '7c687bb2-7684-4122-b022-d2ddfa4fa2bd', label: 'HUH YUNJIN (LE SSERAFIM) - 허윤진' },
        { candidate: '37781fcf-7584-4034-abdd-a8f7aa445664', question: '9a610ce5-1a69-46bc-bc48-b30182a99b75', label: 'YUNJIN (LE SSERAFIM) - 허윤진' },
      ],
      [
        { candidate: 'c49431a6-99be-4c86-9872-56f4abe15a5e', question: '56602b8d-aadd-4441-8128-074e457e7659', label: 'HYEIN (NewJeans) - 혜인' },
        { candidate: '6da51655-3e5b-47a8-aad7-d266b2858556', question: 'd525486c-7129-43a0-a414-247ab4ed194f', label: 'HYEIN - 혜인' },
      ],
      [
        { candidate: '65f2e483-3ca1-4b79-b0ae-479a78b91804', question: '0c57b64b-6848-4431-ae33-4bf88945f2ec', label: 'MINNIE ((G)I DLE) - 민니' },
        { candidate: '021b63d7-f4d0-41e0-9245-5d08d71bb588', question: '3e3137e9-40e4-4959-b18e-ccd4f5fc1a73', label: 'MINNIE (i dle) - 민니' },
      ],
      [
        { candidate: '7a5eb7fd-ef88-46a9-a38c-b39ec9dd2226', question: 'd664f910-6f29-4d8c-a304-db2355e9b002', label: 'YUQI (i dle) - 우기' },
        { candidate: 'b5d59743-5498-4702-bdfa-47fc6bb0c428', question: '749801b2-0455-4bda-bfc1-a78ff92f492a', label: 'YUQI ((G)I DLE) - 우기' },
      ],
    ],
  },
];

// Keep the alternate if the primary is missing, for example in a subset.
// Key by the underlying candidate where possible. Quiz outlines only send
// the question ID, and the lightweight distractor pool only sends labels.
function forDraw(rows, game, getId) {
  if (!game || !Array.isArray(rows)) return rows;
  const ids = new Set(rows.map(getId));
  const skip = new Set();
  for (const [primary, alternate] of game.pairs) {
    if (ids.has(primary.candidate)) skip.add(alternate.candidate);
  }
  return rows.filter(row => !skip.has(getId(row)));
}

function uniqueCandidates(cupId, candidates) {
  return forDraw(candidates, games.find(g => g.cupId === cupId), row => row?.id);
}

function uniqueQuizQuestions(quizId, questions) {
  const game = games.find(g => g.quizId === quizId);
  if (!game) return questions;
  const byQuestion = new Map(game.pairs.flat().map(x => [x.question, x.candidate]));
  return forDraw(questions, game, row => {
    if (row?.source_worldcup_id && row.source_worldcup_id !== game.cupId) return null;
    return row?.source_candidate_id || byQuestion.get(row?.id);
  });
}

function quizChoiceKey(quizId, text) {
  const game = games.find(g => g.quizId === quizId);
  if (!game) return text;
  for (const [primary, alternate] of game.pairs) {
    for (const entry of [primary, alternate]) {
      if (entry.label === text || entry.label.split(' - ')[0] === text) return primary.label;
    }
  }
  return text;
}

module.exports = { uniqueCandidates, uniqueQuizQuestions, quizChoiceKey };
