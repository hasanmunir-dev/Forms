# Questionnaire: structure and research mapping

> Generated from `src/config/questionnaire.ts` by `npm run docs:questionnaire`. Do not edit by hand.

**30 questions** (17 from the paper's Appendix, 13 added) in 5 sections.

The paper states four research questions (RQ1-RQ4) and **no formal hypotheses**; none were invented. "Maps to" refers to those RQs and to sections of the paper.

Questions marked *conditional* are shown only to respondents who report using generative AI for documentation (they skip otherwise).

## A. Background

A few questions about you, so we can describe who took part. Your answers are reported only in aggregate.

| # | Question | Type | Req. | Variable | Maps to | Source |
|---|---|---|---|---|---|---|
| 1 | Which best describes your current role? | Dropdown | Yes | Role | Respondent profile (Table 1) | Paper Q1 |
| 2 | How many years of professional or academic experience do you have in software, data or a related field? | Single choice | Yes | Experience | Respondent profile (Table 1) | Paper Q2 |
| 3 | Which generative AI tools do you use? | Multiple choice | Yes | AI tool | Respondent profile (Table 1); RQ1 | Paper Q3 |
| 4 | Which country do you currently live in? | Dropdown | No | Country of residence | Target population (§3.1) | **Added** |
| 5 | I feel confident writing technical documentation in English. | Likert (5-pt) | Yes | English-as-second-language factor | Second-language factor (§5.4) | **Added** |

## B. Usage

How you use AI tools when writing technical documentation.

| # | Question | Type | Req. | Variable | Maps to | Source |
|---|---|---|---|---|---|---|
| 6 | How often do you use AI to help write technical documentation? *(conditional)* | Single choice | Yes | Usage frequency | RQ1 | Paper Q4 |
| 7 | Which types of documents do you write with AI help? *(conditional)* | Multiple choice | Yes | Document type | RQ1 (Table 2) | Paper Q5 |
| 8 | Which AI tool do you use most for documentation? *(conditional)* | Dropdown | Yes | Main AI tool | RQ1 (Table 1) | **Added** |
| 9 | Please name the other AI tool you use most. *(conditional)* | Short text | Yes | Main AI tool (other) | RQ1 (Table 1) | **Added** |
| 10 | What are your main reasons for using AI when writing documentation? *(conditional)* | Multiple choice | Yes | Motivation for AI use | RQ1; Speed and second language (§5.1, §5.4) | **Added** |
| 11 | In a typical document, roughly what percentage of the final text comes from AI? *(conditional)* | Number | Yes | Degree of AI authorship | RQ1; RQ4 | **Added** |

## C. Quality

How you judge documentation written with AI help. Indicate how much you agree with each statement.

| # | Question | Type | Req. | Variable | Maps to | Source |
|---|---|---|---|---|---|---|
| 12 | AI-assisted documentation is clear and easy to understand. *(conditional)* | Likert (5-pt) | Yes | Perceived clarity | RQ2 (Table 3) | Paper Q6 |
| 13 | AI-assisted documentation is technically accurate. *(conditional)* | Likert (5-pt) | Yes | Perceived accuracy | RQ2 (Table 3) | Paper Q7 |
| 14 | AI-assisted documentation covers everything a reader needs. *(conditional)* | Likert (5-pt) | Yes | Perceived completeness | RQ2 (Table 3) | Paper Q8 |
| 15 | AI-assisted documentation is concise, without extra words. *(conditional)* | Likert (5-pt) | Yes | Perceived conciseness | RQ2 (Table 3) | Paper Q9 |
| 16 | Overall, AI improves the quality of my documentation. *(conditional)* | Likert (5-pt) | Yes | Perceived overall quality | RQ2 (Table 3) | Paper Q10 |
| 17 | Documentation written with AI is better than documentation I write without AI. *(conditional)* | Likert (5-pt) | Yes | Perceived quality vs. manual writing | RQ2; Comparison with earlier studies (§5.5) | Paper Q11 |
| 18 | Using AI helps me write documentation faster. *(conditional)* | Likert (5-pt) | Yes | Perceived speed | RQ2 context: speed vs. quality (§1.2, §2.3, §6.1) | **Added** |
| 19 | AI-written documentation reads more fluently than documentation I write myself. *(conditional)* | Likert (5-pt) | Yes | Perceived fluency | RQ2; Fluent but wrong (§2.4, §5.2) | **Added** |

## D. Problems and review

Problems you have faced and how you check AI-written content.

| # | Question | Type | Req. | Variable | Maps to | Source |
|---|---|---|---|---|---|---|
| 20 | Which problems have you faced with AI-written documentation? *(conditional)* | Multiple choice | Yes | Problems faced | RQ3 (Table 4) | Paper Q12 |
| 21 | How often have you found factual or technical errors in AI-written documentation? *(conditional)* | Single choice | Yes | Error encounter frequency | RQ3; Hallucination risk (§2.4) | **Added** |
| 22 | Which of these problems is the most serious for you? *(conditional)* | Dropdown | Yes | Most serious problem | RQ3; Most common problem (§4.4, §5.3) | **Added** |
| 23 | How much do you edit AI-written documentation before using it? *(conditional)* | Single choice | Yes | Editing level | RQ4 (Table 5) | Paper Q13 |
| 24 | I always check AI-written content against the actual code before publishing it. *(conditional)* | Likert (5-pt) | Yes | Verification habit | RQ4 | Paper Q14 |
| 25 | When you review AI-written documentation, what do you usually check? *(conditional)* | Multiple choice | Yes | Review practice | RQ4; Recommendations for developers (§6.2) | **Added** |
| 26 | Does writing in English as a second language make you rely more on AI for documentation? | Yes / No | Yes | English-as-second-language factor | Second-language factor (§5.4) | Paper Q15 |
| 27 | How easy is it for you to notice small mistakes in AI-written English text? *(conditional)* | Rating (5-pt) | Yes | Error detection ability | RQ4; Second-language factor (§5.4) | **Added** |

## E. In your own words

Open questions. Please avoid confidential or identifying details.

| # | Question | Type | Req. | Variable | Maps to | Source |
|---|---|---|---|---|---|---|
| 28 | Describe one good or bad experience you have had using AI for documentation. *(conditional)* | Long text | No | Qualitative experience | RQ3 (themes, §4.4) | Paper Q16 |
| 29 | What rules, if any, should companies, teams or universities set for using AI in documentation? | Long text | No | Qualitative policy views | Significance for industry, education and policy (§1.4, §6.2) | Paper Q17 |
| 30 | What would most improve the quality of AI-assisted documentation for you? *(conditional)* | Long text | No | Qualitative improvement needs | RQ3; RQ4 | **Added** |

## Why each added question exists

- **Q4 `country`** — The study is open worldwide. The paper's Lahore eligibility check is replaced by self-reported country, the only location data collected (no IP geolocation), so results can be broken down by region.
- **Q5 `english_confidence`** — The paper's motivation and §5.4 rest on English being a second language, but the instrument has only one yes/no item (Q15). A self-rated confidence measure gives a continuous variable to relate to AI reliance (Q15) and perceived clarity.
- **Q8 `main_tool`** — Table 1 of the paper reports 'Main AI tool' (ChatGPT / Copilot / Claude-Gemini-other), but Q3 only records which tools are used, not which is primary. Without this question Table 1 cannot be filled from the data.
- **Q9 `main_tool_other`** — Follow-up so 'Other' is not an opaque category. Shown only when 'Other' is chosen.
- **Q10 `motivations`** — RQ1 asks how many use AI and for what; §5.1 and §5.4 interpret usage as saving time and compensating for English. Those interpretations are currently assumptions - this question tests them directly instead of inferring motives from usage.
- **Q11 `ai_share`** — Q4 measures how often AI is used but not how much of a document it writes. The share of AI text is the exposure that makes review (RQ4) matter, and gives a numeric variable for correlation with editing level (Q23).
- **Q18 `q_speed`** — The paper's central claim is that AI makes documentation faster but not necessarily better (§1.2, §6.1). The instrument measures quality but never speed, so that contrast cannot be shown from your own data. This item lets you compare perceived speed with the four quality ratings.
- **Q19 `q_fluency`** — §5.2 ('Clear does not mean correct') argues AI text is fluent whether or not it is accurate. Fluency is distinct from the 'clarity' item (Q6), so it is needed to test whether fluency ratings run ahead of accuracy ratings.
- **Q21 `error_frequency`** — Q12 records whether incorrect information was ever a problem, not how often. Frequency separates a rare slip from a routine hazard, which is what the paper's accuracy argument (§2.4, §5.2) depends on.
- **Q22 `top_problem`** — The abstract, §4.4 and §5.3 all report 'the most common problem'. A multi-select (Q12) shows which problems occur, not which matters most. Shown only to respondents who reported at least one problem.
- **Q25 `check_items`** — RQ4 asks how much people check AI output; Q13/Q14 give intensity but not content. §6.2 recommends checking commands, code samples and version numbers, so this shows whether practice matches the recommendation.
- **Q27 `error_notice`** — §5.4 argues second-language writers may find it harder to spot small errors in fluent English, which makes review more important. That claim is untested in the instrument; this measures it directly and can be compared with Q5 and Q15.
- **Q30 `open_improve`** — The two original open questions ask about past experience and policy. This one captures what respondents want to change in the tool or in their own practice, which feeds the developer guidance in §6.2 with respondents' own words.

## Notes on original questions

- **Q1 `role`** (paper Q1) — The paper's original options were only professional developer, CS student or both. The study is now open to all technical roles worldwide, so the role list is broadened; the question's purpose (respondent profile) is unchanged.
- **Q2 `experience`** (paper Q2) — Bands extended beyond '3+ years' so experienced respondents can be told apart in a worldwide sample.
- **Q3 `ai_tools`** (paper Q3) — The tool list is extended beyond ChatGPT, Copilot, Claude and Gemini to cover other widely used assistants.
- **Q24 `check_code`** (paper Q14) — Wording kept as in the paper because Table 5 and §5.3 depend on it. Note 'always' is an absolute that can push respondents toward disagreement; consider this when interpreting results.
- **Q28 `open_experience`** (paper Q16) — Made optional to limit respondent burden in a 30-question survey; confirm with your supervisor.
