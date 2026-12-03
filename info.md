\# Project: VoxPath — AI-Powered English Speaking Coach



\## 1. Your Role



Act as a senior product architect, UX designer, full-stack engineer and AI application developer.



Your task is to design and build a functional English speaking training application called \*\*VoxPath\*\*.



Do not simply produce a technical proposal or mockup. Build a working application with a clean architecture, reusable components, persistent data storage and a functional AI-powered speaking practice workflow.



Work iteratively. First inspect the existing development environment and repository. Then establish the architecture, implement the MVP, test it and document how to run it.



Avoid unnecessary complexity. Prioritise a usable product over an impressive but incomplete architecture.



\## 2. Product Vision



VoxPath is a personalised English speaking development platform for non-native English speakers who want to improve their ability to communicate naturally and confidently in professional and social environments.



This is NOT a conventional English vocabulary or grammar learning application.



The primary objective is to develop the user's ability to:



\- Speak spontaneously without preparing a full script.

\- Express complex ideas clearly.

\- Participate in professional meetings.

\- Engage in natural conversations and networking.

\- Explain opinions and support them with reasoning.

\- Ask meaningful questions.

\- Respond to unexpected questions.

\- Disagree professionally and diplomatically.

\- Deliver short presentations and speeches.

\- Communicate confidently in Australian workplaces and community organisations.



The application should progressively develop the user's real-world communication ability.



\## 3. Target User Profile



The initial user is an adult Chinese-speaking professional living in Australia.



Background:

\- Non-native English speaker.

\- Works in wireless engineering and enterprise IT support.

\- Studies a Master of Analytics at UNSW.

\- Participates in local community organisations.

\- Is a NSW Justice of the Peace.

\- Is a member of the Burwood Multicultural Advisory Committee.

\- Regularly interacts with colleagues, customers, community representatives, local councillors and politicians.



The user wants to improve Australian English communication, especially spontaneous speaking, professional networking, public discussions and structured argumentation.



Important learning preferences:



\- Direct and honest feedback.

\- No unnecessary encouragement or generic praise.

\- Preserve the user's natural speaking style.

\- Do not force native-speaker-level vocabulary.

\- Focus on clarity, fluency, logic and practical communication.

\- Explain why an expression is incorrect or unnatural.

\- Prioritise actionable corrections.



The application should support additional user profiles in the future.



\## 4. Core Application Modules



\### Module A: Daily Training Dashboard



Create a central dashboard showing:



\- Today's training missions.

\- Daily completion percentage.

\- Current streak.

\- Total practice minutes.

\- Weekly training target.

\- Current speaking level.

\- Historical progress.

\- Weakest communication skills.

\- Recommended next exercise.



Daily training should take approximately 20–30 minutes.



The application should generate a balanced daily training plan covering different speaking skills.



Example daily schedule:



1\. Warm-up conversation — 5 minutes.

2\. Spontaneous speaking — 5 minutes.

3\. Listening and response — 5 minutes.

4\. Pronunciation and intonation — 5 minutes.

5\. Professional scenario simulation — 10 minutes.



Allow users to complete individual missions independently.



\### Module B: AI Voice Coach



This is the most important feature.



Implement an interactive voice practice interface.



The user should be able to:



\- Start recording using a microphone.

\- Speak naturally.

\- Stop recording.

\- Listen to their original recording.

\- View speech transcription.

\- Receive detailed AI feedback.

\- Compare their original expression with improved alternatives.

\- Repeat the exercise.



The application must retain the original audio locally by default.



Each speaking exercise should generate the following analysis.



\#### 1. Pronunciation



Evaluate:



\- Individual word pronunciation.

\- Difficult consonants and vowels.

\- Syllable clarity.

\- Word stress.

\- Sentence stress.

\- Connected speech.

\- Sound reductions.

\- Pronunciation consistency.



Where technically possible, use phoneme-level alignment or acoustic analysis.



Do not claim to identify an exact pronunciation error from transcription text alone.



If the available audio analysis is insufficient, mark the result as uncertain and explain the limitation.



\#### 2. Fluency



Evaluate:



\- Words per minute.

\- Speaking duration.

\- Long pauses.

\- Filler words.

\- Unnecessary repetitions.

\- Hesitation frequency.

\- Sentence completion.

\- Speaking rhythm.



Provide actionable recommendations.



Example:



"Your speaking pace was 165 words per minute. You spoke quite quickly during the second half of the response, which reduced clarity."



Do not impose a universal ideal speaking speed. Evaluate pace in relation to intelligibility and the exercise context.



\#### 3. Intonation and Delivery



Evaluate where technically possible:



\- Pitch variation.

\- Sentence-final intonation.

\- Emphasis.

\- Monotony.

\- Unnatural stress patterns.

\- Speaking confidence indicators based on observable delivery features.



Avoid making psychological or personality judgments from voice characteristics.



\#### 4. Grammar



Identify:



\- Incorrect tense usage.

\- Subject-verb agreement.

\- Articles.

\- Prepositions.

\- Sentence structure.

\- Incorrect word forms.

\- Incomplete sentences.



Show the original sentence, corrected sentence and a short explanation.



\#### 5. Vocabulary and Expression



Identify:



\- Unnatural expressions.

\- Incorrect collocations.

\- Repetitive vocabulary.

\- Overly complicated expressions.

\- Opportunities to use more natural Australian English.



Provide three levels of correction:



A. Minimal correction — preserve the user's original expression.



B. Natural expression — how a fluent Australian English speaker might express the same idea.



C. Professional expression — a more structured version suitable for meetings and formal discussions.



Do not automatically rewrite every sentence into sophisticated native-speaker English.



\#### 6. Logic and Communication



Analyse the actual content of the response.



Evaluate:



\- Whether the main point is clear.

\- Whether arguments follow a logical sequence.

\- Whether examples support the argument.

\- Whether the response directly answers the question.

\- Whether unnecessary information is included.

\- Whether the conclusion is clear.



Use a simple framework:



Position → Reason → Example → Conclusion.



Do not force this framework when another structure is more appropriate.



\### Module C: Speaking Practice Modes



Create the following practice modes.



\#### Mode 1: Spontaneous Speaking



The AI gives an unexpected question.



The user has limited preparation time and must answer without writing a script.



Example questions:



\- What makes someone a good community representative?

\- Should local councils invest more in digital inclusion?

\- What are the challenges facing multicultural communities?

\- How is AI changing the workplace?

\- What makes a good leader?



Difficulty should increase progressively.



\#### Mode 2: Real-world Roleplay



Simulate realistic conversations.



Available scenarios:



1\. Networking with a local councillor.

2\. Introducing yourself at a community event.

3\. Participating in a Multicultural Advisory Committee meeting.

4\. Discussing a technical problem with a customer.

5\. Explaining a technical solution to management.

6\. Participating in a workplace meeting.

7\. Disagreeing with a colleague professionally.

8\. Speaking with a senior community representative.

9\. Introducing yourself to an unfamiliar person.

10\. Giving a short public presentation.



The AI should act as a realistic conversation partner.



It should not reveal the next question before the conversation progresses.



The AI should respond naturally and introduce unexpected follow-up questions.



At the end, generate a complete performance report.



\#### Mode 3: Opinion and Argumentation



Train the user to express complex opinions.



Topics should include:



\- Technology.

\- Artificial intelligence.

\- Public policy.

\- Multiculturalism.

\- Community development.

\- Economics.

\- Leadership.

\- Local government.

\- Education.

\- Social issues.



The AI should challenge the user's reasoning with follow-up questions.



The goal is to improve spontaneous thinking and verbal argumentation.



\#### Mode 4: Pronunciation Laboratory



Allow users to select a difficult word, sentence or recorded passage.



The AI should:



\- Identify difficult sounds.

\- Explain mouth positioning where appropriate.

\- Highlight word stress.

\- Provide a reference pronunciation.

\- Allow repeated recordings.

\- Compare attempts where supported by acoustic analysis.



Support Australian English as the default pronunciation target.



\#### Mode 5: Listening and Response



Play or generate an English question, statement or short conversation.



The user must respond verbally.



Gradually increase:



\- Speaking speed.

\- Accent variation.

\- Sentence complexity.

\- Topic complexity.

\- Unexpected follow-up questions.



Focus on listening comprehension and response speed.



\### Module D: Mission and Gamification System



Make the application feel like a structured personal development programme.



Implement:



\- Daily missions.

\- Weekly challenges.

\- Experience points (XP).

\- Consecutive practice streaks.

\- Achievement badges.

\- Skill levels.

\- Progress milestones.

\- Personal training history.



Example achievements:



\- First Conversation.

\- Five-Day Streak.

\- First Three-Minute Speech.

\- Clear Communication.

\- Professional Networking.

\- Meeting Contributor.

\- Confident Speaker.



Avoid making XP the primary measure of progress.



The actual skill assessment should be based on performance over time.



The user should not be able to artificially improve their skill rating simply by completing many easy exercises.



\## 5. Speaking Assessment Framework



Create a consistent assessment framework.



Use six main dimensions:



1\. Fluency.

2\. Pronunciation.

3\. Grammar.

4\. Vocabulary.

5\. Intonation and Delivery.

6\. Logical Structure.



Each dimension should have a score from 0 to 100.



However:



\- Separate directly measurable metrics from subjective AI assessments.

\- Show confidence levels for AI-generated evaluations.

\- Explain why a score was assigned.

\- Do not invent precision where the audio evidence is insufficient.

\- Keep historical scoring methodology consistent.



Display:



\- Overall communication score.

\- Individual skill scores.

\- Weekly changes.

\- Monthly trends.

\- Strengths.

\- Weaknesses.

\- Recommended exercises.



Do not rely on one recording to determine the user's overall English proficiency.



Use multiple exercises and historical performance.



\## 6. Personalised Learning Engine



Create a system that tracks the user's recurring weaknesses.



Examples:



\- Frequently incorrect prepositions.

\- Excessive use of filler words.

\- Unclear sentence endings.

\- Repeated pronunciation problems.

\- Poor logical transitions.

\- Difficulty responding to unexpected questions.



The AI should automatically generate targeted exercises based on these weaknesses.



Example:



If the user repeatedly struggles with articles, generate short speaking exercises that naturally require article usage.



If the user struggles with spontaneous responses, increase the number of unexpected follow-up questions.



If the user speaks too quickly, introduce exercises focusing on pacing and sentence emphasis.



Avoid repeating exercises the user has already mastered.



\## 7. AI Architecture



Design the system to support multiple AI providers.



Do not tightly couple the application to one LLM provider.



Separate the following services:



\- Speech-to-text.

\- Text-to-speech.

\- Pronunciation analysis.

\- LLM feedback generation.

\- Conversation simulation.

\- Learning plan generation.



Use provider adapters so different services can be replaced independently.



Potential integrations:



\- OpenAI speech and transcription APIs.

\- Anthropic Claude API for conversational reasoning and feedback.

\- Whisper-compatible transcription services.

\- Local speech recognition models.

\- Phoneme alignment and pronunciation assessment tools.



Important:



Claude should not be expected to directly perform acoustic pronunciation analysis simply because it receives a transcript.



Use appropriate speech-processing tools for audio-related evaluation.



The system should distinguish:



1\. Transcript-based analysis.

2\. Audio-based analysis.

3\. LLM-based reasoning and feedback.



Each assessment should indicate which evidence was used.



\## 8. User Interface and Experience



Design a modern, clean and professional interface.



Visual direction:



\- Minimalist.

\- Modern productivity application.

\- Desktop-first, responsive on mobile.

\- Clear information hierarchy.

\- Dark and light themes.

\- Simple navigation.

\- Attractive progress visualisations.



Suggested navigation:



Dashboard

Daily Missions

Speaking Practice

Roleplay

Pronunciation Lab

Progress

Settings



The voice recording interface should be particularly simple.



The user should be able to start speaking within one or two clicks.



Avoid excessive dashboards, charts and decorative gamification.



\## 9. Data and Privacy



The application will contain personal voice recordings.



Privacy is important.



Requirements:



\- Local-first storage where practical.

\- Audio retention controlled by the user.

\- Ability to delete recordings.

\- No automatic public sharing.

\- API credentials stored securely.

\- No hardcoded API keys.

\- Clear indication when audio is sent to an external provider.

\- Avoid sending unnecessary personal information to LLM providers.



Provide an option to delete all personal training data.



Design the data model to support future synchronisation and backup.



\## 10. Technical Implementation



Before selecting the technology stack:



1\. Inspect the development environment.

2\. Identify available runtimes and dependencies.

3\. Recommend a maintainable architecture.

4\. Explain major technical trade-offs briefly.

5\. Begin implementation.



Prefer a modular architecture.



The application should support future expansion without requiring a complete rewrite.



Do not overengineer the MVP.



Prioritise:



\- Reliable audio recording.

\- Accurate transcription.

\- Useful AI feedback.

\- Persistent exercise history.

\- Functional daily missions.

\- Basic progress tracking.



\## 11. Development Roadmap



Build in phases.



\### Phase 1 — Functional MVP



Implement:



\- User dashboard.

\- Daily missions.

\- Microphone recording.

\- Audio playback.

\- Speech transcription.

\- AI grammar and vocabulary feedback.

\- Basic fluency metrics.

\- Roleplay conversation.

\- Exercise history.

\- Local data persistence.



\### Phase 2 — Advanced Speech Analysis



Implement:



\- Phoneme-level pronunciation analysis.

\- Word stress.

\- Sentence stress.

\- Intonation.

\- Speaking pace.

\- Pause analysis.

\- Audio comparison between attempts.



\### Phase 3 — Personalised Learning



Implement:



\- Long-term weakness tracking.

\- Adaptive difficulty.

\- Personalised exercises.

\- Weekly assessments.

\- Skill progression.

\- Advanced roleplay scenarios.



\### Phase 4 — Advanced Features



Explore:



\- Multiple AI providers.

\- Offline speech recognition.

\- Mobile companion interface.

\- Personal learning analytics.

\- Custom scenario creation.

\- Exportable progress reports.



\## 12. Acceptance Criteria



The MVP is not complete until the following workflow works end-to-end:



1\. User opens the dashboard.

2\. User receives a daily speaking mission.

3\. User reads the question.

4\. User records their spoken response.

5\. The system saves the recording locally.

6\. The audio is transcribed.

7\. The AI analyses grammar, vocabulary, logic and communication.

8\. Audio metrics are calculated where supported.

9\. The user receives actionable feedback.

10\. The user can repeat the exercise.

11\. The system compares the attempts.

12\. Progress is saved.

13\. The dashboard updates the user's training history.



Provide automated tests for critical functionality.



Also provide:



\- README.md.

\- Installation instructions.

\- Environment variable example.

\- API integration documentation.

\- Database schema.

\- Known limitations.

\- Future development recommendations.



\## 13. Working Principles



Follow these principles throughout development:



\- Build working features rather than static mockups.

\- Do not fabricate AI assessment results.

\- Never claim pronunciation accuracy based only on a transcript.

\- Clearly distinguish measured data from AI opinions.

\- Keep the interface simple.

\- Make the learning experience practical and engaging.

\- Use Australian English as the default language target.

\- Preserve the user's natural communication style.

\- Prioritise long-term improvement over superficial scores.



Start by inspecting the project environment and proposing the MVP architecture. Then implement the application step by step.



Do not stop after producing the architecture document. Continue until the first functional MVP is running and tested.



额外建议你加入的三个功能

上面的 Prompt 已经覆盖了主要需求，但我认为还有三个功能值得重点考虑。

1\. Before \& After 对比

这是整个软件最有价值的长期功能之一。



例如，你在第一天回答：



"What do you think makes a good leader?"



三个月后，系统再次给你同一个问题。



它能够比较：

\- 语速是否更自然。

\- 停顿是否减少。

\- 语法错误是否减少。

\- 词汇是否更加准确。

\- 逻辑结构是否更加完整。

\- 是否能够更快地回应问题。

这比单纯看英语等级更能反映真实进步。

2\. AI 不要只当老师，也要当对手

我特别希望你加入一个功能：Challenge Mode。



例如，你在 MAC 模拟会议上提出一个数字包容项目。



AI 扮演另外一位委员会成员，连续提出质疑：

\- How would you measure the success of this initiative?

\- What would be the estimated cost?

\- How would you reach older residents who are not digitally connected?

\- Why should the council prioritise this over other community programs?

你必须即时回答。



这实际上是在训练你未来真正需要的能力：不仅能发表观点，还能在压力下捍卫自己的观点。

3\. 建立自己的英语能力档案

建议每个月生成一份报告：



VOXPATH — MONTHLY PERFORMANCE REPORT



Month: December 2026



Speaking Skills

\- Fluency: 68

\- Pronunciation: 72

\- Grammar: 75

\- Vocabulary: 70

\- Intonation: 65

\- Logical Structure: 78



Key Improvements

\- Reduced unnecessary pauses.

\- Improved sentence structure.

\- Better use of transition expressions.



Recurring Weaknesses

\- Incorrect preposition usage.

\- Limited sentence stress variation.

\- Hesitation when answering unexpected questions.



Next Month's Focus

1\. Spontaneous speaking.

2\. Australian English pronunciation.

3\. Professional disagreement.

4\. Public speaking.







以上分数仅为展示格式，不是实际评估。

最后：我对技术路线的建议

我不建议第一版就做成非常复杂的多模型 AI 平台。



先把以下链路做扎实：

\#chatgpt-mermaid-\_r\_oh\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r\_oh\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r\_oh\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r\_oh\_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r\_oh\_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r\_oh\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r\_oh\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r\_oh\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r\_oh\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r\_oh\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r\_oh\_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r\_oh\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r\_oh\_ p{margin:0;}#chatgpt-mermaid-\_r\_oh\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r\_oh\_ .label text,#chatgpt-mermaid-\_r\_oh\_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .node rect,#chatgpt-mermaid-\_r\_oh\_ .node circle,#chatgpt-mermaid-\_r\_oh\_ .node ellipse,#chatgpt-mermaid-\_r\_oh\_ .node polygon,#chatgpt-mermaid-\_r\_oh\_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .rough-node .label text,#chatgpt-mermaid-\_r\_oh\_ .node .label text,#chatgpt-mermaid-\_r\_oh\_ .image-shape .label,#chatgpt-mermaid-\_r\_oh\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r\_oh\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .rough-node .label,#chatgpt-mermaid-\_r\_oh\_ .node .label,#chatgpt-mermaid-\_r\_oh\_ .image-shape .label,#chatgpt-mermaid-\_r\_oh\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r\_oh\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r\_oh\_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r\_oh\_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-\_r\_oh\_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-\_r\_oh\_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r\_oh\_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-\_r\_oh\_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r\_oh\_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-\_r\_oh\_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r\_oh\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r\_oh\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r\_oh\_ .icon-shape,#chatgpt-mermaid-\_r\_oh\_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r\_oh\_ .icon-shape p,#chatgpt-mermaid-\_r\_oh\_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-\_r\_oh\_ .icon-shape .label rect,#chatgpt-mermaid-\_r\_oh\_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r\_oh\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r\_oh\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r\_oh\_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node rect,#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].cluster rect,#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r\_oh\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r\_oh\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r\_oh\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r\_oh\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r\_oh\_ \[data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r\_oh\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r\_oh\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r\_oh\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r\_oh\_ .node tspan\[font-weight="normal"],#chatgpt-mermaid-\_r\_oh\_ .edgeLabels tspan\[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r\_oh\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .node rect,#chatgpt-mermaid-\_r\_oh\_ .node circle,#chatgpt-mermaid-\_r\_oh\_ .node ellipse,#chatgpt-mermaid-\_r\_oh\_ .node polygon,#chatgpt-mermaid-\_r\_oh\_ .node path{fill:rgb(229, 243, 255);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r\_oh\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r\_oh\_ .mermaid-decision .label-container{fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r\_oh\_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r\_oh\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r\_oh\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Daily MissionVoice RecordingSpeech-to-TextAudio AnalysisAI Language CoachDetailed FeedbackRepeat ExerciseCompare PerformanceLearning Profile











技术上，第一版可以考虑：

\- 前端：React + TypeScript。

\- 桌面端：先做响应式 Web App，之后再考虑 Tauri。

\- 数据库：SQLite。

\- 语音识别：Whisper 或其他兼容服务。

\- AI 分析：Claude API。

\- 语音分析：独立的声学分析模块。

这些只是建议，最终应由 Claude 根据你的开发环境和实际语音服务能力确定。



还有一个很重要的决定：第一版先不要追求完全离线。 你需要的是可靠的训练体验，而不是为了本地化增加大量开发工作。以后可以逐步加入本地语音识别和模型。



我的建议是：把 VoxPath 当成一个真正会长期使用的个人软件，而不是一次性的英语练习项目。



每天 20–30 分钟，持续 180 天。如果系统能真正帮助你从「脑子里有想法，但说不出来」转变为「能够自然参与复杂英语讨论」，它的价值就已经远远超过普通英语学习 App 了。

