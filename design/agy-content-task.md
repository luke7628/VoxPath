# Task: write the VoxPath content bank

Create the file `server/content/bank.json`. It must be valid JSON matching the `ContentBank` TypeScript type in `shared/types.ts` (read that file first; follow field names and allowed values exactly). Do not create or edit any other file. Do not run shell commands.

Audience: an adult Chinese-speaking professional in Sydney (wireless engineering / enterprise IT support, Master of Analytics student at UNSW, NSW Justice of the Peace, member of the Burwood Multicultural Advisory Committee). Goal: spontaneous speaking, meetings, community networking, professional disagreement, short presentations, in Australian English. Write natural, realistic prompts; no generic textbook questions. Use Australian spelling.

## questions (exactly 100)
- ids: `q-001` … `q-100`, all `kind: "answer"`.
- 15 `warmup` (difficulty 1-2, everyday/personal, targetSeconds 45-60).
- 35 `spontaneous` (difficulty 1-5 spread evenly, unexpected questions, targetSeconds 60-90).
- 30 `opinion` (difficulty 2-5, topics: technology, artificial intelligence, public policy, multiculturalism, community development, economics, leadership, local government, education, social issues; targetSeconds 90-120; the prompt should ask for a position with reasons).
- 20 `listening` (difficulty 1-5; prompt is a short spoken statement or question from another person, 1-3 sentences, that the user must respond to verbally, e.g. a colleague's remark in a meeting; targetSeconds 45-75; set `context` to who is speaking).
- `skills` tags: pick 1-3 from: articles, prepositions, tense, conditionals, comparatives, modal-verbs, hedging, transitions, conclusions, giving-examples, disagreeing, asking-questions, summarising, explaining-technical, storytelling, pacing, quick-response.
- `topic`: short lowercase string.
- Include the five examples from the brief somewhere: "What makes someone a good community representative?", "Should local councils invest more in digital inclusion?", "What are the challenges facing multicultural communities?", "How is AI changing the workplace?", "What makes a good leader?".

## scenarios (exactly 12)
ids `s-01` … `s-12`, `kind: "conversation"`. The first 10 are, in order:
1 Networking with a local councillor; 2 Introducing yourself at a community event; 3 Multicultural Advisory Committee meeting (user proposes a digital inclusion program); 4 Discussing a technical problem with a customer (Wi-Fi outage); 5 Explaining a technical solution to management; 6 Workplace meeting (project prioritisation); 7 Disagreeing with a colleague professionally; 8 Speaking with a senior community representative; 9 Introducing yourself to an unfamiliar person; 10 Giving a short public presentation then taking audience questions.
Plus 11 JP duty: explaining to a member of the public what you can and cannot witness; 12 UNSW group project: negotiating task allocation.
Each: `aiRole` (specific person, Australian), `setting`, `userGoal`, `opening` (AI's natural first line, 1-2 sentences, Australian conversational tone), `challengerAngles` (5 tough but fair follow-up questions), difficulty 2-5, topic.

## sounds (exactly 40)
ids `p-01` … `p-40`, `kind: "sound"`. Practical sentences the user would actually say at work or in the community (10-20 words). Each `focus` targets a difficulty common for Mandarin speakers: TH sounds, final consonants, consonant clusters, L vs R, V vs W, short vs long vowels (ship/sheep), word stress on multi-syllable words, sentence stress on new information, linking and connected speech, weak forms (to, for, and, of), rising vs falling intonation for questions, Australian vowels (e.g. "day", "no"). `tip`: one or two sentences explaining mouth position or stress. `stress`: the same sentence with stressed words in CAPITALS. difficulty 1-5.

When finished, reply only with: counts per section.
