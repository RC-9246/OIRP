// Original practice material. The places, studies and survey data in this paper are fictional.
globalThis.READING = [
  {
    "title": "The little house on Barlow Quay",
    "paragraphs": [
      {
        "label": "A",
        "text": "Halfway along Barlow Quay, a narrow brick building seems to have been designed for a remarkably small person. It has a slate roof, a chimney and a front door that comes barely to an adult’s shoulder. Visitors often assume that it was built as a shelter for the men who tied up the barges. In fact, nobody was expected to spend more than a few minutes inside. What needed protection from the weather was a machine for recording the height of the river. Even the chimney had a mechanical purpose. A tiny stove beneath it kept the water in the apparatus from freezing."
      },
      {
        "label": "B",
        "text": "When the building went up in 1894, the merchants of Barlow had already been collecting information about the river for twenty years. A clerk walked down to the quay at noon and read a scale cut into the stonework. This was useful enough for settling arguments about the depth of water available to a particular vessel at lunchtime. What the figures could not tell the merchants was how often a heavily loaded barge, unable to reach the quay during the day, might have got through after dark. The prospect of doing business at hours when the clerk was asleep persuaded them to pay for a continuous record."
      },
      {
        "label": "C",
        "text": "The instrument was assembled locally. A narrow pipe connected the river to a well below the floor of the building. Water could pass through the pipe in either direction. As the level in the well rose and fell, it carried a hollow copper float with it. Attached to the top of the float was a fine chain, which passed over a toothed wheel. A small iron counterweight hung from the other end, keeping the links engaged with the teeth. The turning wheel moved a pen backwards and forwards along the axis of a drum. A sheet of paper was wrapped tightly round this cylinder, which a clock turned once a week. The result was a continuous ink line, with the passage of time recorded in one direction and changes in water level in the other."
      },
      {
        "label": "D",
        "text": "Every Monday morning the attendant visited the little house. Before disturbing the mechanism she drew a vertical line in pencil on the sheet at the precise position of the pen and wrote the time beside it. This allowed the office staff to work out how much the clock had gained or lost. She then replaced the sheet, wound the clock and slipped the old chart into a long envelope for delivery to the harbour office. There an assistant used the time mark to correct the horizontal scale, picked out the highest and lowest readings for each day and copied these figures into a leather-bound ledger. It was this compact volume that the merchants consulted."
      },
      {
        "label": "E",
        "text": "One curious feature of the charts went unreported in the official figures. On weekday mornings there were pairs of small, closely spaced peaks, the second invariably lower than the first. The merchants blamed the nearby mills, whose owners sometimes released water without warning. Yet the peaks persisted throughout a fortnight when both mills were shut for repairs. The explanation emerged during a strike. For six days the ferries that carried factory hands from one bank to the other stayed at their moorings, and for six mornings the little peaks disappeared. The narrow connecting pipe had softened the effect of each passing vessel, but had not eliminated it."
      },
      {
        "label": "F",
        "text": "By 1930, larger vessels were using a new dock downstream and the merchants had little use for the recorder. The books went to the town library. The charts, considered too bulky to keep, passed to a local bookbinder who used them to strengthen the covers of cheap account books. His choice of glue turned out to be fortunate. Decades later, a conservator found that a little moisture was enough to release the sheets intact, even in places where the paper had been folded back on itself."
      },
      {
        "label": "G",
        "text": "Recovering the dates was a different matter. The binder had generally trimmed away the margins bearing the attendant’s handwriting. Some of the surviving charts, however, showed distinctive sequences of unusually high water. Local newspapers had printed daily reports of flooding, often listing the successive heights reached at the quay. By matching the sequences, researchers were able to assign a week and a year to a number of sheets. A few dates could even be checked independently. When the harbour office moved premises, its staff had posed for a series of photographs with their most recent charts pinned up behind them. Enlargements revealed just enough of the ink lines to identify three of the recovered originals."
      }
    ],
    "groups": [
      {
        "kind": "tfng",
        "instruction": "Do the following statements agree with the information in Reading Passage 1? Choose TRUE if the statement agrees, FALSE if it contradicts the passage, or NOT GIVEN if there is no information on this.",
        "items": [
          {
            "n": 1,
            "prompt": "The brick building was originally intended to accommodate workers on the quay.",
            "key": [
              "FALSE"
            ],
            "explanation": "A — The building sheltered the recorder. A place for the workers is the mistaken explanation given by visitors."
          },
          {
            "n": 2,
            "prompt": "The merchants wanted to know whether loaded barges could reach the quay at night.",
            "key": [
              "TRUE"
            ],
            "explanation": "B — The noon readings missed the possibility of vessels getting through after dark, which motivated the investment."
          },
          {
            "n": 3,
            "prompt": "The clerk who took the noon readings was offered a job at the new recording station.",
            "key": [
              "NOT GIVEN"
            ],
            "explanation": "B — The clerk’s earlier duties are described, but no offer of employment is mentioned in the account of the changeover."
          }
        ]
      },
      {
        "kind": "diagram",
        "instruction": "Label the diagram. Choose ONE WORD ONLY from the passage for each answer.",
        "items": [
          {
            "n": 4,
            "prompt": "Flexible link attached to the float ___",
            "key": [
              "chain"
            ],
            "explanation": "C — A fine chain runs from the float over the toothed wheel."
          },
          {
            "n": 5,
            "prompt": "Iron object that keeps the link taut ___",
            "key": [
              "counterweight"
            ],
            "explanation": "C — The counterweight hangs from the free end of the chain."
          },
          {
            "n": 6,
            "prompt": "Rotating part that supports the paper ___",
            "key": [
              "drum",
              "cylinder"
            ],
            "explanation": "C — The drum is the cylinder that carries the paper and turns once a week. Both names refer to the same part."
          }
        ],
        "title": "The river recorder",
        "limit": 1,
        "figure": "            toothed wheel\n                ╭─○─╮\n         4 ───► │   │       pen\n                │   │        ↓\n                │ [ 5 ]   ╭──┬────╮\n                │         │  6    │ ↻\n  water  ~~~[float]~~~    ╰───────╯\n             well          paper on\n                         outer surface"
      },
      {
        "kind": "flow",
        "instruction": "Complete the flow-chart. Choose ONE WORD ONLY from the passage for each answer.",
        "items": [
          {
            "n": 7,
            "prompt": "The attendant marks the pen’s position using a ___.",
            "key": [
              "pencil"
            ],
            "explanation": "D — Before touching the mechanism, the attendant adds a pencil line to record the pen’s exact position."
          },
          {
            "n": 8,
            "prompt": "The used sheet is sent to the office in an ___.",
            "key": [
              "envelope"
            ],
            "explanation": "D — The old chart travels to the harbour office in a long envelope."
          },
          {
            "n": 9,
            "prompt": "After correcting for errors in timing, the assistant enters the daily extremes in a ___.",
            "key": [
              "ledger",
              "volume"
            ],
            "explanation": "D — The daily maximum and minimum go into a ledger. The next sentence calls that book a compact volume."
          }
        ],
        "title": "Processing a week’s readings",
        "limit": 1
      },
      {
        "kind": "sentence",
        "instruction": "Complete the sentences. Choose ONE WORD ONLY from the passage for each answer.",
        "items": [
          {
            "n": 10,
            "prompt": "A temporary interruption to services showed that the ___ were responsible for the pairs of peaks.",
            "key": [
              "ferries"
            ],
            "explanation": "E — The peaks continued during mill repairs but vanished when the ferries stopped operating."
          },
          {
            "n": 11,
            "prompt": "The type of ___ used by the bookbinder made it possible to separate the charts from the covers.",
            "key": [
              "glue"
            ],
            "explanation": "F — Moisture loosened the bookbinder’s glue and allowed the sheets to be removed without tearing."
          }
        ],
        "limit": 1
      },
      {
        "kind": "short",
        "instruction": "Answer the questions. Choose ONE WORD ONLY from the passage for each answer.",
        "items": [
          {
            "n": 12,
            "prompt": "Which publications provided a record of the changing water levels during floods?",
            "key": [
              "newspapers"
            ],
            "explanation": "G — Daily flood reports in local newspapers let researchers date the sequences of high water."
          },
          {
            "n": 13,
            "prompt": "What did researchers enlarge to confirm the dates of three charts?",
            "key": [
              "photographs"
            ],
            "explanation": "G — Enlargements of the office photographs showed the lines on three of the charts behind the staff."
          }
        ],
        "limit": 1
      }
    ]
  },
  {
    "title": "What gets repaired at a repair café?",
    "paragraphs": [
      {
        "label": "A",
        "text": "At its first meeting, the Linden Street repair café occupied six tables at the back of a public library. Volunteers brought tools, local residents brought faulty household goods and the librarian made tea. In return for the free use of the room, the organisers agreed to tell the library how many objects they had saved from the rubbish tip. At closing time, the owner of a radio that now worked beautifully declined to take it home. She had bought a replacement months before and just wanted to see whether her father’s radio could be made to play again. Should it go on the list?"
      },
      {
        "label": "B",
        "text": "Over the next two years, a research team followed the fortunes of the Linden Street project and five others. The first difficulty was establishing whose needs these events served. On paper, the popularity of repairs to lamps and toasters suggested that small electrical goods should be given more space. Researcher Anna Bell spent several Saturdays with a clipboard at the bus stop opposite the library. Among the people who knew about the café but had never attended, she kept hearing about dining chairs with loose joints. A broken chair, unlike a toaster, is awkward to carry on a bus. The register of arrivals was, in effect, also a record of what could be transported."
      },
      {
        "label": "C",
        "text": "Inside the building, the speed with which a volunteer could diagnose a fault was a source of considerable pride. Yet a brisk diagnosis could have unexpected consequences. Omar Yuen made sound recordings at the worktables and later played short extracts back to both parties separately. On hearing a volunteer announce that a switch was ‘finished’, one visitor took this to mean that her kettle was beyond repair. The volunteer had meant that a new switch, available for a modest sum, would put everything right. Both recalled the encounter as perfectly straightforward. Only when their accounts were placed side by side did the extent of the misunderstanding become apparent."
      },
      {
        "label": "D",
        "text": "Another assumption concerned the direction in which knowledge travelled. Each volunteer wore a badge identifying a specialism, while visitors wore only their first names. Following the path of a single sewing machine through a crowded session, researcher Beth Silva noticed that its owner had taught two electricians how to adjust the tension of the thread before either had located the electrical fault. In her field notes Silva began drawing arrows between people whenever a technique changed hands. By the end of the afternoon the distinction between those who had come to teach and those who had come to learn was hard to sustain."
      },
      {
        "label": "E",
        "text": "Even if a device left the room in working order, its future was uncertain. The team rang a sample of households three months after a visit and again after a year. Some items that had been in regular use at the first call were now in cupboards because the original problem had returned. Conversely, several appliances recorded as failures on the day of the event were back in service. Their owners had eventually tracked down the parts they needed. The proportion of successful repairs changed surprisingly little between the two calls, but the membership of that category had altered substantially."
      },
      {
        "label": "F",
        "text": "One project had already tried to capture these complexities. To qualify for a grant it had introduced a detailed questionnaire, asking about the age of each object, the alternatives available to its owner and the distance travelled to the event. The form took so long to complete that a queue formed outside. Two volunteers put down their tools to help with registration, leaving a single person to carry out repairs. Within a month the organisers had abandoned the exercise. A method designed to demonstrate the value of the service was reducing its capacity to provide one."
      },
      {
        "label": "G",
        "text": "A less conspicuous change at Linden Street proved more durable. A volunteer put a pair of identical kitchen scales on the front table. One was in pieces and the other was assembled. Children began pointing out where the loose components belonged, and adults waiting for their turn joined in. A neighbouring group copied the arrangement, substituting a pair of bicycle pumps. Neither group required anyone to attend a class or even to admit to being interested in how things worked."
      },
      {
        "label": "H",
        "text": "For its final report the team proposed a simple sampling scheme. At each session a volunteer would draw a starting number from a bag and then approach every fifth visitor, beginning with that number. Before any tools came out, the selected visitor would be asked what would probably happen to the item in the absence of the café. Six months later, a brief call would establish its actual fate. The gap between the two accounts would give the organisers a better indication of their contribution. The report was careful to add that an intention, however sincerely expressed, could never be treated as an observation."
      }
    ],
    "groups": [
      {
        "kind": "headings",
        "instruction": "Choose the correct heading for each of paragraphs B–E from the list of headings below.",
        "items": [
          {
            "n": 14,
            "prompt": "Paragraph B",
            "key": [
              "v"
            ],
            "explanation": "B — The register reflects which objects can be transported, omitting demand for repairs to bulky furniture."
          },
          {
            "n": 15,
            "prompt": "Paragraph C",
            "key": [
              "ii"
            ],
            "explanation": "C — The visitor and the volunteer interpret the same diagnosis quite differently."
          },
          {
            "n": 16,
            "prompt": "Paragraph D",
            "key": [
              "vii"
            ],
            "explanation": "D — An owner teaches electricians a technique, reversing the expected roles of visitor and volunteer."
          },
          {
            "n": 17,
            "prompt": "Paragraph E",
            "key": [
              "iv"
            ],
            "explanation": "E — The proportion of successes is stable even as objects move in and out of use."
          }
        ],
        "title": "List of Headings",
        "options": [
          "An appeal for a wider range of tools",
          "A conversation understood in two different ways",
          "The benefits of offering a formal course",
          "Similar totals conceal a change in individual outcomes",
          "Why a list of items may give a misleading picture of demand",
          "A solution to the problem of finding premises",
          "An exchange that challenges the roles assigned to participants"
        ]
      },
      {
        "kind": "information",
        "instruction": "Which paragraph contains the following information? Choose the correct letter, A–H. You may use any letter more than once.",
        "items": [
          {
            "n": 18,
            "prompt": "an attempt to collect evidence that left fewer people available to do practical work",
            "key": [
              "F"
            ],
            "explanation": "F — Two of the three repairers had to stop work to help people fill in the questionnaire."
          },
          {
            "n": 19,
            "prompt": "an example of a successful repair after which the owner no longer wanted the item",
            "key": [
              "A"
            ],
            "explanation": "A — Although the radio worked again, its owner had already replaced it and declined to take it back."
          },
          {
            "n": 20,
            "prompt": "an idea for involving people while they waited that was adopted at a second location",
            "key": [
              "G"
            ],
            "explanation": "G — A second group adapted the display of dismantled and assembled scales by using bicycle pumps."
          }
        ],
        "options": [
          "Paragraph A",
          "Paragraph B",
          "Paragraph C",
          "Paragraph D",
          "Paragraph E",
          "Paragraph F",
          "Paragraph G",
          "Paragraph H"
        ]
      },
      {
        "kind": "features",
        "instruction": "Match each research method with the researcher who used it. Choose the correct letter, A, B or C.",
        "items": [
          {
            "n": 21,
            "prompt": "representing the movement of skills between people in diagram form",
            "key": [
              "C"
            ],
            "explanation": "D — Beth Silva used arrows to record each transfer of a technique."
          },
          {
            "n": 22,
            "prompt": "seeking the views of residents who had not made use of the service",
            "key": [
              "A"
            ],
            "explanation": "B — Anna Bell interviewed people at the bus stop, including residents who knew about the café but had never attended."
          },
          {
            "n": 23,
            "prompt": "using extracts of recorded material to obtain separate accounts of the same event",
            "key": [
              "B"
            ],
            "explanation": "C — Omar Yuen played extracts back to the two participants independently."
          }
        ],
        "title": "Researchers",
        "options": [
          "Anna Bell",
          "Omar Yuen",
          "Beth Silva"
        ]
      },
      {
        "kind": "summary",
        "instruction": "Complete the summary using the list of words and phrases, A–G, below.",
        "items": [
          {
            "n": 24,
            "prompt": "Every fifth visitor would be invited to take part, with a ___ chosen for each session.",
            "key": [
              "D"
            ],
            "explanation": "H — Drawing a number from a bag determines where to begin counting visitors."
          },
          {
            "n": 25,
            "prompt": "Before work began, visitors would describe the ___ for their object if the service were unavailable.",
            "key": [
              "A"
            ],
            "explanation": "H — The initial question asks what would probably happen in the absence of the café."
          },
          {
            "n": 26,
            "prompt": "A ___ would then reveal what had really happened to it after half a year.",
            "key": [
              "F"
            ],
            "explanation": "H — The proposal uses a brief telephone call six months later to establish the actual outcome."
          }
        ],
        "title": "A proposed way to assess the service",
        "options": [
          "likely outcome",
          "cost of replacement",
          "written guarantee",
          "random starting point",
          "volunteer’s opinion",
          "follow-up call",
          "second repair"
        ]
      }
    ]
  },
  {
    "title": "In defence of the imperfect copy",
    "paragraphs": [
      {
        "label": "A",
        "text": "A visitor to a sculpture gallery pauses in front of a marble horse. Beside it stands a plaster version, made when the animal still possessed both ears. The visitor glances from one to the other and walks on. An attendant later complains that the copy has distracted attention from the original. I should have been more concerned had the visitor shown no inclination to compare them. In a gallery where the prevailing instruction, however politely expressed, is to keep one’s distance, the presence of a second horse has prompted a small piece of independent research."
      },
      {
        "label": "B",
        "text": "There is a familiar defence of the museum replica. It can travel to places to which the original cannot safely be sent, and people who would otherwise be excluded from an encounter with the object can enjoy something of the experience. This is an admirable ambition. Yet it leaves the replica in a curiously vulnerable position. Give the local museum the means to borrow the marble horse and, on this account, the plaster one has ceased to have a purpose. My interest is in what the second horse might contribute even if the first were permanently available."
      },
      {
        "label": "C",
        "text": "Consider the smooth patch that appears on the neck of the plaster horse. A catalogue might describe it as a defect in the casting. But suppose the person making the mould deliberately filled a deep groove with wax for fear that the mould would catch in it and damage the marble when removed. The patch would then constitute evidence of a judgement about the relative importance of preserving an object and recording its surface. Before we could make that claim with any confidence, we should need to know how the workshop operated. The copy has given us a reason to investigate a craft that the finished marble alone would scarcely have brought to mind."
      },
      {
        "label": "D",
        "text": "Nor is the loss of information always incidental to the usefulness of a replica. A coloured relief can be difficult to read in a photograph because a dark line may be either the edge of a raised figure or a stripe of paint. In an uncoloured cast, under a lamp that can be moved, the distinction is easily explored. It would be perverse to conclude that colour was unimportant to the maker of the relief. The merit of the cast lies in allowing us, for a particular purpose and for a limited time, to set colour aside."
      },
      {
        "label": "E",
        "text": "The same argument has implications for the scale at which objects are reproduced. A student who has spent an afternoon examining an enlargement of a seal may be astonished to discover that the original would fit on a fingernail. The enlargement has made the pattern intelligible at the expense of making the engraver’s achievement almost incomprehensible. Put a cast of the seal at its actual size next to the enlargement and the student can begin to appreciate the difficulty of cutting those lines."
      },
      {
        "label": "F",
        "text": "A different problem arises when a series of copies is made over a long period. It is tempting to arrange them by date and read the sequence as a history of the gradual deterioration of the original. A missing fold of drapery on the latest cast might, however, have been lost from an intermediate model from which that cast was taken. Establishing which object was in contact with which mould can be more informative than establishing the year in which each copy was sold."
      },
      {
        "label": "G",
        "text": "Most visitors can readily grasp these complications. The real obstacle, I believe, is the convention that a museum label should settle a question once and for all. A label that gives two plausible explanations for a difference between a cast and its source, and identifies a detail that would help to discriminate between them, offers a visitor something quite precise to do. A long inventory of technical terms, even if every term is carefully defined, may leave the same visitor at a loss as to where to look."
      },
      {
        "label": "H",
        "text": "If I were asked to redesign the display of the two horses, I would begin by moving the plaster animal until both heads could be seen from a single position. I would also make available a drawing showing where the separate pieces of the mould met. The seams visible on the plaster would then have a context. I see little to be gained by projecting the missing ear back on to the marble, an effect that would give the satisfying impression that one problem had been solved while concealing several more interesting ones."
      },
      {
        "label": "I",
        "text": "There will, of course, be occasions when a damaged replica tells us very little and occupies space urgently needed for something else. Age alone is a poor argument for keeping it. Equally, a digital model that reproduces the marble surface with extraordinary precision cannot retrospectively tell us which risks a nineteenth-century caster was prepared to take. The question to put to any proposed replacement is a modest one. Which enquiries that are possible now will remain possible once the exchange has been made?"
      }
    ],
    "groups": [
      {
        "kind": "single",
        "instruction": "Choose the correct letter, A, B, C or D.",
        "items": [
          {
            "n": 27,
            "prompt": "What does the writer suggest about the visitor in the opening paragraph?",
            "key": [
              "B"
            ],
            "explanation": "A — The writer sees the act of comparing the two horses as a small piece of independent research.",
            "options": [
              "The visitor should have spent longer examining the marble.",
              "The visitor’s behaviour indicates an active interest in the display.",
              "The visitor was unsure which of the two objects was the original.",
              "The visitor had failed to understand an instruction from the attendant."
            ]
          },
          {
            "n": 28,
            "prompt": "What limitation does the writer identify in the familiar argument for making replicas?",
            "key": [
              "D"
            ],
            "explanation": "B — If access alone justifies a replica, the case for it disappears when the original becomes available.",
            "options": [
              "It assumes that the public prefers local collections to travelling exhibitions.",
              "It pays too little attention to the danger of transporting plaster.",
              "It exaggerates the number of people who are unable to visit museums.",
              "It gives a replica no role once access to the original is assured."
            ]
          },
          {
            "n": 29,
            "prompt": "The writer’s account of the smooth patch on the horse’s neck is intended to illustrate how",
            "key": [
              "A"
            ],
            "explanation": "C — Filling the groove is a possible protective decision. The writer says workshop practices must be checked before accepting that explanation.",
            "options": [
              "an apparent flaw could lead to an investigation of a working practice.",
              "a catalogue entry can establish the cause of damage to a sculpture.",
              "a repair to an original can be dated by examining the material used.",
              "a technique for making moulds can eliminate the risk of damage."
            ]
          },
          {
            "n": 30,
            "prompt": "What point does the writer make about the uncoloured cast of a relief?",
            "key": [
              "C"
            ],
            "explanation": "D — Removing colour temporarily makes it easier to distinguish a raised edge from a line of paint.",
            "options": [
              "It reveals what the artist intended the viewer to notice first.",
              "It provides the most convenient way to photograph a complex design.",
              "It helps the viewer distinguish between two kinds of visual detail.",
              "It shows that the original colours were added after the carving was finished."
            ]
          }
        ]
      },
      {
        "kind": "endings",
        "instruction": "Complete each sentence with the correct ending, A–G, below.",
        "items": [
          {
            "n": 31,
            "prompt": "Studying an enlarged version of a seal on its own can",
            "key": [
              "E"
            ],
            "explanation": "E — A larger image clarifies the pattern but disguises the challenge of engraving on a minute surface."
          },
          {
            "n": 32,
            "prompt": "Showing a life-size cast of the seal alongside the enlargement can",
            "key": [
              "C"
            ],
            "explanation": "E — Comparing the actual size with the enlargement reveals the skill needed to cut the lines."
          },
          {
            "n": 33,
            "prompt": "Treating a succession of casts as a simple chronological record can",
            "key": [
              "F"
            ],
            "explanation": "F — A feature missing from a later cast may have disappeared from an intermediate model, not the original."
          },
          {
            "n": 34,
            "prompt": "A label that sets out competing interpretations can usefully",
            "key": [
              "A"
            ],
            "explanation": "G — The writer recommends pointing out a detail that could help the visitor choose between explanations."
          }
        ],
        "options": [
          "suggest a particular feature for the visitor to examine.",
          "establish when the workshop first offered copies for sale.",
          "bring the technical skill of the original maker into focus.",
          "eliminate the need for further investigation of the original.",
          "make a design easier to follow while obscuring the difficulty of producing it.",
          "create a false impression of changes to the original object.",
          "give priority to the explanation most popular with specialists."
        ]
      },
      {
        "kind": "multi",
        "instruction": "Choose TWO letters, A–E.",
        "items": [
          {
            "n": 35,
            "prompt": "",
            "key": [
              "B"
            ],
            "explanation": "H — The proposed arrangement would let a visitor see both heads from a single position."
          },
          {
            "n": 36,
            "prompt": "",
            "key": [
              "E"
            ],
            "explanation": "H — The drawing would indicate where sections of the mould met, explaining the visible seams."
          }
        ],
        "title": "Which TWO changes would the writer make to the display of the horses?",
        "pick": 2,
        "options": [
          "Use light to restore a lost feature on the original.",
          "Allow visitors to compare the heads without changing position.",
          "Remove the marks left by the casting process.",
          "Place the plaster horse in a separate room.",
          "Provide an illustration of the joins in the mould."
        ]
      },
      {
        "kind": "ynng",
        "instruction": "Do the following statements agree with the views of the writer in Reading Passage 3? Choose YES if the statement agrees, NO if it contradicts the writer, or NOT GIVEN if the writer’s view is not expressed.",
        "items": [
          {
            "n": 37,
            "prompt": "The difficulties involved in interpreting casts are beyond the abilities of most museum visitors.",
            "key": [
              "NO"
            ],
            "explanation": "G — The writer says that most visitors can understand the complications and identifies the style of museum labels as the obstacle."
          },
          {
            "n": 38,
            "prompt": "Museums should invite visitors to take part in deciding which replicas to retain.",
            "key": [
              "NOT GIVEN"
            ],
            "explanation": "I — The writer proposes a test for deciding what to keep, but does not say who should participate in that decision."
          },
          {
            "n": 39,
            "prompt": "The fact that a replica is old is insufficient reason to preserve it.",
            "key": [
              "YES"
            ],
            "explanation": "I — The writer explicitly rejects age alone as a convincing argument for retention."
          },
          {
            "n": 40,
            "prompt": "A sufficiently accurate digital model of a sculpture will reveal the choices made by earlier makers of casts.",
            "key": [
              "NO"
            ],
            "explanation": "I — Even an exceptionally precise model of the marble cannot reveal what risks an earlier caster accepted."
          }
        ]
      }
    ]
  }
];

globalThis.WRITING = [
  {
    "min": 150,
    "prompt": "You should spend about 20 minutes on this task.\n\nThe chart below shows the percentage of adults in the town of Westford who used five different public library services in 2005 and 2025. Each adult could use more than one service.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nWrite at least 150 words.",
    "chart": {
      "title": "Use of public library services in Westford",
      "labels": [
        "Borrowing books",
        "Using computers",
        "Reading newspapers",
        "Attending events",
        "Using study rooms"
      ],
      "unit": "% of adults",
      "series": [
        {
          "name": "2005",
          "values": [
            68,
            22,
            41,
            12,
            19
          ]
        },
        {
          "name": "2025",
          "values": [
            54,
            38,
            16,
            29,
            38
          ]
        }
      ]
    }
  },
  {
    "min": 250,
    "prompt": "You should spend about 40 minutes on this task.\n\nWrite about the following topic.\n\nSome people think that the best way to improve life in cities is to provide more public spaces where people can meet. Others believe that it is more important to improve the quality of housing.\n\nDiscuss both these views and give your own opinion.\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words."
  }
];

// The compact 0–80% layout is for the supplied Westford chart only. All other
// charts use the general renderer, which derives the scale from their data.
(() => {
  'use strict';
  const example = JSON.parse(JSON.stringify(globalThis.WRITING[0].chart));
  function same(expected, actual) {
    if (typeof expected !== 'object') return expected === actual;
    if (!actual || typeof actual !== 'object' || Array.isArray(expected) !== Array.isArray(actual)) return false;
    if (Array.isArray(expected) && expected.length !== actual.length) return false;
    const keys = Object.keys(expected);
    return keys.length === Object.keys(actual).length &&
      keys.every(k => Object.hasOwn(actual, k) && same(expected[k], actual[k]));
  }

  const escape = value => String(value).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const {title, unit, labels, series} = example;
  const description = labels.map((label,i) => label + ', ' +
    series.map(s => s.name + ' ' + s.values[i] + '%').join(', ')).join('. ');
  const ink = index => 'fill-opacity="' + (index ? '.23' : '.84') + '" stroke="currentColor" stroke-width=".8"';
  const key = series.map((s,i) =>
    `<rect x="${383+i*80}" y="32" width="16" height="12" ${ink(i)}/>` +
    `<text x="${406+i*80}" y="43">${escape(s.name)}</text>`).join('');
  const ticks = Array.from({length:9},(_,i) => {
    const y = 225-i*21;
    return `<path d="M51 ${y}H536" stroke="currentColor" stroke-opacity="${i ? '.24' : '1'}"/>` +
      `<text x="44" y="${y+5}" text-anchor="end">${i*10}</text>`;
  }).join('');
  const pairs = labels.map((label,i) => {
    const x = 104+i*96;
    const bars = series.map((s,j) => {
      const value = s.values[i], height = value*21/10;
      const left = x-26+j*28, y = (2250-value*21)/10;
      return `<rect class="w-bar" x="${left}" y="${y}" width="24" height="${height}" ${ink(j)}/>` +
        `<text class="w-value" x="${left+12}" y="${(y-5).toFixed(1)}" text-anchor="middle">${value}</text>`;
    }).join('');
    return bars + `<path d="M${x} 225v5" stroke="currentColor"/>` +
      `<text transform="rotate(-30 ${x+18} 244)" x="${x+18}" y="244" text-anchor="end">${escape(label)}</text>`;
  }).join('');

  // currentColor keeps text, outlines and both bar shades legible in the
  // exam surface's black-on-white, white-on-black and yellow-on-black modes.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 550 330" role="img"
    style="display:block;width:100%;max-width:38em;min-width:26em;height:auto;margin:0 auto;background:var(--paper,#fff)"
    fill="currentColor" font-family="Arial,Helvetica,sans-serif">
    <title>${escape(title)}</title><desc>${escape(description)}</desc>
    <text x="275" y="20" font-size="17" font-weight="bold" text-anchor="middle">${escape(title)}</text>
    <g font-size="14"><text x="56" y="43">${escape(unit)}</text>${key}${ticks}
      <path d="M56 57V225" stroke="currentColor"/>${pairs}
    </g>
  </svg>`;
  globalThis.WritingChart = chart => same(example,chart) ? svg : null;
})();
