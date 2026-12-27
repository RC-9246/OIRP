# Interaction timing and motion

[Observed controls](official-matrix.md) · [Release checks](release-gate.md) · [Static alignment](validation.md)

OIRP uses the newer public practice layout. The [IELTS Academic samples](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test) identify differences in time limits, highlighting and notes. Only the demo was measured. Timed centres and different test vendors may behave differently.

## Additional observations for alpha.4

See [the four window sizes and regional film](visual-variants.md). The context-menu hover, commit and dismissal were visible in 40 ms samples. We could not isolate an easing curve and added no artificial delay. The selection toolbar remains available for underlining. Changes to a writing task's completion state are immediate. The public sample sometimes redrew at navigation.

A fractional first-line offset of 12.2 px on a resized field exposed a jump to the top of the row instead of the input. Alignment now uses the rendered field height to distinguish a wrapped prompt. [The regression](../tests/questions-motion.test.cjs) covers both destinations. WebKit and Chromium both verified a jump back to the 2 px inset and a stationary passage. With reduced motion, a single final position was observed in Chromium.

## Live public demo

The reference session used a 1280 × 800 CSS pixel viewport, desktop Chromium and default zoom. We sampled rendered rectangles and computed colours while triggering visible controls. Repeated values are omitted in the [trace and curve fit](../tools/motion-fit.py). No official exam text, screenshots, audio or program code is included.

| Trigger | Observation | OIRP behaviour and limits |
|---|---|---|
| [Reading](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) · select a radio answer | White row to `#bbd8f0`, 200 ms ease-in. Hover alone stayed white. An intermediate observation was `#eaf3fa`. | The chosen row transitions independently. Changing selection restores the previous row. Multi-select shares this treatment. |
| Header options | Background enters black at 5% opacity over 200 ms linear, leaves over 100 ms. The icon stayed at x=1155. | Same durations on the menu and notes controls. Higher contrast on inverse themes. |
| Jump to a text field | One-pixel `#535353` edge to `#418ec8` plus a one-pixel outer ring. Entry 100 ms and exit 200 ms, both linear. | Focus moves as soon as a field is selected. Tab and Shift+Tab use native focus movement. A visible field did not move on Tab from 8 to 9 in the demo. |
| Number 1 → 3 and arrow 7 → 8 | The active number changed first. The right pane eased into place. For 7 → 8 the field moved from y=369 to y=163 above a pane starting at y=161. Clicking 7 from far away first revealed its field. | 500 ms symmetric cubic interpolation for direct jumps. Keep the heading for the first item in a group. Give inline fields a 2 px inset. Clamp to available scroll space. Large jumps may reveal the target first. Passage and header remain still. |
| Split handle | On hover, handle background `#f9f9f9` → `#e1e1e1`. The rail approached 10% black over 200 ms ease-out and cleared on exit. A pointer drag of 107 px moved the handle x=623 → 730 without a settling animation. | Match the hover and follow the pointer. Keyboard arrows and double-click reset are accessibility conveniences. The demo did not respond to the left arrow in this observation. |
| Notes panel | Header width 1280 → 980 → 1280. Divider x=623 → 473 → 623 in discrete reflows. No continuous slide observed. | Immediate reflow. On narrow screens the panel overlays the page. No artificial pause to reproduce browser scheduling. |
| Options dialog | No transform or opacity transition on the observed rows or containers. Heading received focus. Closing returned focus to Options. | Show the panel immediately, announce the heading, preserve keyboard dismissal. Browser render timing can vary. |
| [Writing](https://demo-ielts.inspera.com/player/?assessmentRunId=131013741&context=exam) · Next | Label changed to Part 2. Editor remained at x=659, y=217 with opacity 1, no transform. Focus stayed on Next. | No slide or fade. OIRP can focus the new editor so typing works immediately. Answers and counts remain separate. |
| [Listening](https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam) · Play | Button at x=592, y=481, 99 × 47. Hover black → `#404040` without CSS transition. The first sample without the button was 75–97 ms after the action was dispatched. | Instant colour switch. Clicking Play removes the overlay and establishes the deadline. No added delay. The observation bounds a sample and does not establish a 97 ms effect. |
| Flags, drag, timer and submission | A comparable timed flow could not be measured in the public sample. [IDP](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works) documents time warnings. | Markers, drop acceptance and locks update immediately. The 10- and 5-minute warnings use a local 3 s treatment with text for assistive technology. The exact centre flash rate remains unknown. |

For the vertical scroll model we fitted a linear, quadratic, cubic and quartic symmetric curve to each trace, permitting a separate input delay. Run `python3 tools/motion-fit.py`. Cubic fits gave 484 ms and 504 ms, with normalized RMS errors of 0.0123 and 0.0109. Several fits are close. We rounded the duration to 500 ms and omit the fitted dispatch delay. Those numbers describe two sampled interactions only. Cursor position, browser scheduling and missed frames influence them.

Keyboard, touch, wheel, typing, a new target and a section change cancel the current scroll. The system Reduce Motion setting skips the movement and CSS transitions. It replaces the blink with a visible outline. Only the section clock determines the deadline. No UI animation is awaited before accepting input or marking the work.

## Independent video check

The [British Council China tutorial](https://www.chinaielts.org/about-ielts/computer/guide) shows an older interface. These frame observations explain where we kept distinct behaviours. Both clips are 1920 × 1080 at 25 fps. A 40 ms step is the video sampling interval. A one-frame cut cannot establish a zero-time response.

| Reference | Time in the recording | Observed frames |
|---|---|---|
| [Standard](https://assets.ielts.chinaielts.org/api/assets/ielts-cms/20388058-67bb-4ee7-afb3-6420f014f5dc) | 00:52.52–53.04 and 01:19.24–19.28 | Question indicator changed in adjacent frames. The answer background took about 0.48 s to turn pale blue. A review tick and round marker appeared together. |
| Standard | 01:53.32–53.36, 02:01.36–01.40 | Settings and overlay appeared and disappeared together in adjacent frames. |
| [UKVI](https://assets.ielts.chinaielts.org/api/assets/ielts-cms/6d6bce24-0bf7-4149-9372-0da91c25f0f1) | 03:22.96–23.32 | Right pane moved while the left stayed still. This clip alone cannot distinguish an automatic jump from a wheel gesture. |
| UKVI | 04:59.36–05:01.44 and 05:17.56–17.60 | Drag image, dashed green target, immediate placement, then a later return to the bank. The 2.08 s includes the human gesture. OIRP supports keyboard dropdowns and swaps. |
| UKVI | 08:19.56–19.64, 09:17.84–18.00 and 09:26.48–26.68 | Selection turned yellow. The older floating note faded out in about 0.16–0.20 s. OIRP follows the newer notes panel and does not apply this effect to the panel. |
| Both | Standard 00:29.52–29.56, UKVI 06:54.80–54.84 | Minute 6 turned red at 5. The tutorial's camera zoom and edits near the end were excluded. |

## Repeat the checks

Run the [shared tests](../tests/exam-boundary.test.cjs) and the [browser and Mac motion exercise](../tests/motion-flow.js). The latter records elapsed milliseconds and a field's offset from the answer pane. Windows checks native WebView2 focus, alignment and styles on its own viewport. Raw observations are not a guarantee of accessibility on all devices.

## 中文摘要

阅读题号跳转采用约 500 毫秒的三次缓入缓出。直接点击、键入、滚轮或触屏可以打断，Tab 键沿用系统焦点逻辑。换题及时间判定立即生效。单选底色、输入框边线、顶栏和分隔条分别采用上表实测反馈。开启系统“减少动态效果”会直接到达目标并以静态边框提示时间。旧版录像中的悬浮笔记、镜头缩放和转场未套用到新版界面。公开练习版、旧版教程与考场软件可能不同，表中估计值仅适用于已观察到的操作。
