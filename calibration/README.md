# What a practice estimate means

[Shared evidence and signal checks for manual and API assessment](../docs/manual-grades.md#evidence-checks-shared-with-api-reviews)

OIRP offers feedback for independent study. No examiner, test provider or score-reporting service is involved. The bundled exercise has no measured predictive accuracy for any cloud or local model.

## Reproduce the checks

Run these from the repository root with Node 22 or later. These commands use local files and do not contact an AI provider.

```sh
node --test tests/grader*.cjs
node calibration/bench.cjs
```

[baseline.json](baseline.json) records three distinct checks.

| Check | Result | Interpretation |
| --- | --- | --- |
| Rule validation | Four of four cases passed | Fixed synthetic model replies exercise the very-short-attempt rule and incomplete responses. This checks the software. |
| Blind review | Two independent AI reviewers agreed on 11 of the 12 criterion pairs for three original scripts | Both reviewers used the same model family. The average absolute criterion difference was 0.083 bands. Scores can agree and still be wrong. |
| Published reference grades | 12 writing and 12 speaking labels indexed, zero predictions submitted | Accuracy, bias and coverage against external grades remain unknown. A missing measurement is represented by null. |

[blind.json](blind.json) contains the original prompts, table and responses. [blind-ratings.json](blind-ratings.json) records the two sets of bands, explanatory summaries and uncertainty. The reviewers saw the work independently before the ratings were compared. They did not use the configured endpoint or the production request pipeline. This first set is small and covers only Academic writing. Do not tune an offset against it.

## Compare additional independent ratings

[official-labels.json](official-labels.json) contains only reference IDs, source pointers and grades. The [official Academic writing examples](https://ielts.org/cdn/Sample-tests/ielts-academic-writing-sample-tasks-2023.pdf) report a single task score per example. The [speaking examples](https://ielts.org/organisations/ielts-for-organisations/understanding-ielts-scoring/resources-for-setting-your-ielts-scores) may be excerpts. Confirm their current order before using the IDs. The materials, recordings and examiner comments have separate rights. OIRP does not download or include them. Review only material you are authorised to use. Permission to read an item does not establish permission to upload it to a model provider.

To assess a reviewer, collect independent estimates without showing that reviewer the labels, examiner commentary, filenames containing scores or other ratings. Freeze the provider, version, prompt and modality. Match IDs only after predictions have been fixed. Compare each writing task with its own label and avoid comparing a two-task Writing score against one task. Keep speech excerpts separate from complete interviews. For a stronger validation study, seek qualified examiners, a larger held-out sample and estimates of sampling uncertainty. Never substitute transcripts for audio when assessing pronunciation.

Keep a private JSON array outside the repository. Each row contains only an ID and either a numeric band in half steps or null for an abstention. For example, an abstention can be represented by `[{"id":"W1A-A","estimate":null}]`. Run the following with your own file path.

```sh
node calibration/bench.cjs /path/to/private-estimates.json
```

The script rejects duplicate and unknown IDs and reports scored, absent and abstained counts separately. MAE is the mean absolute difference in bands. Bias is the mean signed estimate minus reference. Within-half is the fraction of scored examples within 0.5 bands. Run separately per model and compare coverage as well as errors. Keep any later tuning split separate from validation.

## Scoring rules and safeguards

The [official scoring explanation](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail) describes four equal criteria within each writing task and four equal criteria for speaking. [Academic Writing](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing) gives Task 2 double weight. The app calculates both task means, then combines them as `(mean1 + 2 × mean2) / 3`. Speaking receives one mean for the interview. OIRP displays the nearest half band, rounding ties upward. This display convention and the disagreement cutoffs below are local choices. No proprietary examiner rounding algorithm is claimed.

The [writing descriptors](https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-writing-band-descriptors.pdf) on pages 5 and 9 address very short attempts. For 1–20 words OIRP accepts a model's band 1 when its evidence is supported. It withholds contradictory ratings. Blanks stay unscored. Below 150 or 250 words it flags length and requests evidence of underdevelopment. A missing figure prevents a verified academic task achievement rating. Text and numerical chart data are included in the request. Embedded image data are omitted.

The [speaking descriptors](https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-speaking-band-descriptors.pdf) inform the distinction between speech timing, language choice and intelligibility. The app withholds pronunciation and the combined fluency/coherence criterion on transcripts. Recorded feedback requires an endpoint that understands the [Chat Completions WAV input format](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create). Check the model's limits on audio size, count and duration. OIRP screens PCM structure, duration and sample amplitude. It excludes very quiet clips. Full audio estimates require material from all three parts and at least 30 seconds, a minimal guard against empty sessions. That threshold cannot establish adequate coverage or distinguish speech from background sound. The app checks citation bounds. Listen again to verify the model actually heard what it describes.

The client withholds low-confidence ratings and detects identical task submissions or verbatim prompt repeats. These checks cannot establish authorship. It expects a JSON object with per-criterion evidence, a reason and a proposed next step. It checks text quotations against the submission, rejects inconsistent scores and discards unsupported corrections. It cannot determine whether every explanation is true. Each reviewer receives only the submitted material and the common task instructions. A missing review, a difference of at least one section band or a criterion difference of at least 1.5 prevents a combined estimate. Otherwise the app averages the two displayed estimates and rounds to a half band. Similar models may share errors. The full English or Chinese-feedback prompt is generated in [grader.js](../web/grader.js) by `Grader.prompt(type, lang, mode)`.

## Third blind review

A separate [DeepSeek review via DSH](cross-model.json) received only the original synthetic tasks and responses. The three ratings agree on 9 of 12 criteria. The third review matches the first on 9 and the second on 10. Differences of one band involve the first report’s cohesion, the weaker essay’s degree of development and how fully the stronger essay justifies its proposal. Recalculate with `node --test tests/cross-model.test.cjs`. These three short samples measure agreement only. They cannot establish scoring accuracy, replace a human examiner or validate an audio model. No account keys were used to perform this comparison.

## General Training and transcript follow-up

[Three further synthetic samples](held-out.json) were frozen before review. A and B saw the responses separately and used the same model family. C reviewed the synthetic tasks and responses independently through DSH with DeepSeek. Nobody saw another reviewer's grades first. This exercise did not involve an examiner, a production endpoint or real speech.

| Sample | Criteria in order | A | B | C |
|---|---|---|---|---|
| Cedar · informal letter | TA, CC, LR, GRA | 9, 9, 9, 9 | 9, 9, 9, 9 | 9, 9, 9, 9 |
| Hazel · discussion essay | TR, CC, LR, GRA | 6, 6, 6, 6 | 7, 6, 6, 6 | 7, 7, 6, 6 |
| Rowan · invented transcript | LR, GRA | 8, 8 | 8, 9 | 9, 9 |

All three agreed on six of ten rateable criteria. Two additional spoken criteria were withheld by everyone. The strongest disagreements concerned the development and cohesion of the essay, and the limits of extrapolating from a brief written transcript. The letter is a single ceiling example. It gives little evidence about borderline work.

Run `node --test tests/held-out.test.cjs` to verify all 30 excerpts against the original texts and replay the frozen scores through the weighting and missing-audio rules. The replay supplies test-only explanations. It combines the two separate writing samples solely to check the arithmetic. No offset or confidence threshold was fitted to these data.

## Blind cross-check with contrasting writing tasks

[The ferry table, library essay and short transcript](ferry.json) were written for this exercise. A separate reviewer and DeepSeek via DSH independently received the same synthetic text and instructions, with no answer key, grades, audio or private data. Each returned whole bands and exact excerpts. Only those bands and excerpts are retained here. Reviewer B is the DSH review.

| Response | Criteria | A | B |
|---|---|---|---|
| Ferry ticket sales | TA, CC, LR, GRA | 6, 6, 5, 5 | 6, 5, 5, 5 |
| Library fines | TR, CC, LR, GRA | 9, 9, 8, 9 | 8, 8, 9, 9 |
| Sports hall transcript | LR, GRA | 6, 6 | 6, 6 |

The reviewers agreed on 6 of 10 rateable criteria. The four differences were each one band. Both withheld fluency and coherence and pronunciation. The writing means were 5.5 and 8.75 for A, 5.25 and 8.5 for B. Both weighted estimates display as 7.5. Agreement on the displayed number can hide differences in the supporting criteria.

Run `node --test tests/grader-ferry.test.cjs`. The test replays the observations through the manual importer and a local response callback with fixed explanation fields. It checks 20 quotations, both rounds of abstention and separate artificial boundary cases. It does not contact a configured endpoint. No examiner labels, voice recordings or accuracy measurements were obtained in this exercise. The data were not used to change the rubric or thresholds.
