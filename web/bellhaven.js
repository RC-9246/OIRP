// Original OIRP General Training pilot. The same four local tracks serve both
// versions. Duplicate the one dropdown group without mutating Harbour.
(() => {
  'use strict';
  const source = {
    "version": 1,
    "id": "oirp-bellhaven-gt-pilot-1",
    "title": "Bellhaven · Pilot",
    "track": "General Training",
    "reading": [
      {
        "title": "A Saturday in Bellhaven",
        "paragraphs": [
          {
            "label": "A   Paint by the pool",
            "text": "Try outdoor painting beside our old tidal swimming pool. Pick up a box of colours and a folding stool from the kiosk at ten. A tutor will show you how to catch the reflections on the water. At noon, put your finished picture on the railings for an hour. Passers-by can vote for their favourite. Admission costs £6 and includes all materials."
          },
          {
            "label": "B   The last turn of the key",
            "text": "This is the public’s last chance to climb the tower with the old clock mechanism still in place. Join the keeper on Saturday before the new mechanism is fitted in May. She will wind the clock and answer questions on the way down. The stairs are narrow and there is no lift. Families are welcome, but everyone climbing the tower must be at least twelve. Book a place at the museum desk."
          },
          {
            "label": "C   The old apple trail",
            "text": "A short walk through three gardens normally closed to visitors. Learn to recognise a cooking apple without tasting one. The final stop is the orchard behind the school, where the gardeners will give each visitor a young tree to plant at home. Bring a strong bag. In wet weather the walk will go ahead, so choose your footwear accordingly."
          },
          {
            "label": "D   Wheels in the yard",
            "text": "The cycle club has been clearing its garage. Come and choose from a row of second-hand bikes, all checked by a mechanic. Every sale includes a free adjustment a month later. Our neighbouring bakery is lending us its yard for the afternoon. Please use the entrance in Rope Lane, as the shop itself shuts at midday."
          },
          {
            "label": "E   The sound of the square",
            "text": "Would you like to hear how a piece of music takes shape? The town band is opening its morning rehearsal to the public. Sit in on the whole session or slip in during a break. At the end, the conductor will invite the audience to suggest a title for the new piece. The winning name will appear on the concert programme."
          },
          {
            "label": "F   Water under the bridge",
            "text": "Take a seat on the little electric launch and follow the canal out to the reed beds. Six departures from Bridge Steps are listed on the board. Reserve by phone and pay on arrival. If high water prevents the launch passing beneath the road, the crew will offer a later date or return your fare."
          },
          {
            "label": "Bellhaven day tickets",
            "text": "A day ticket gives you unlimited travel on town buses from the moment you buy it until the last service that evening. The two night routes, N1 and N2, require a separate fare. For travel on Sunday, even if you first used your ticket late on Saturday, buy a new one."
          },
          {
            "label": "Buying your ticket",
            "text": "Pay by card at any bus stop with a machine. Drivers sell the same ticket for the same price, but they take cash only and cannot give change. The driver will print the date on the ticket. Show it each time you board. There is no charge for carrying a folded pushchair."
          },
          {
            "label": "Taking a child",
            "text": "One child under fifteen can travel free with each adult day ticket holder. A second child must have a ticket, unless both children are under five, in which case neither needs one. Free travel for children applies throughout the day, including the busy period before nine."
          },
          {
            "label": "A stop to look out for",
            "text": "Because of the flower market, buses in both directions will use a temporary stop outside the library on Saturdays this month. The usual stop at the fountain will be closed. Allow an extra five minutes to walk from the library to the canal."
          }
        ],
        "groups": [
          {
            "kind": "features",
            "title": "Saturday events",
            "instruction": "Match each description to an event, A–F. You may use a letter more than once.",
            "options": [
              "Paint by the pool",
              "The last turn of the key",
              "The old apple trail",
              "Wheels in the yard",
              "The sound of the square",
              "Water under the bridge"
            ],
            "items": [
              {
                "n": 1,
                "prompt": "A purchase entitles you to a service on a future visit.",
                "key": [
                  "D"
                ],
                "explanation": "D includes a bicycle adjustment a month after the purchase."
              },
              {
                "n": 2,
                "prompt": "Visitors can decide which piece of work they like best.",
                "key": [
                  "A"
                ],
                "explanation": "A invites people walking past the displayed pictures to vote for their favourite."
              },
              {
                "n": 3,
                "prompt": "An activity is available for the final time in its present form.",
                "key": [
                  "B"
                ],
                "explanation": "B explicitly offers the public a final climb with the old clock mechanism in place."
              },
              {
                "n": 4,
                "prompt": "Your suggestion could be used in a printed publication.",
                "key": [
                  "E"
                ],
                "explanation": "At E, the title chosen from the audience’s suggestions will appear in the programme."
              },
              {
                "n": 5,
                "prompt": "You might be offered a refund because of conditions on the route.",
                "key": [
                  "F"
                ],
                "explanation": "F offers a refund if the water is too high for the boat to pass under the road."
              },
              {
                "n": 6,
                "prompt": "Visitors should bring something to carry a gift in.",
                "key": [
                  "C"
                ],
                "explanation": "C asks walkers to bring a strong bag for a young tree."
              },
              {
                "n": 7,
                "prompt": "There is a minimum age for taking part.",
                "key": [
                  "B"
                ],
                "explanation": "B requires everyone who climbs the clock tower to be at least twelve."
              }
            ]
          },
          {
            "kind": "tfng",
            "title": "Bellhaven day tickets",
            "instruction": "Compare each statement with the bus information. Choose TRUE if it agrees, FALSE if it contradicts the information, or NOT GIVEN if the text does not say.",
            "items": [
              {
                "n": 8,
                "prompt": "A day ticket bought on Saturday afternoon can be used on Sunday morning.",
                "key": [
                  "FALSE"
                ],
                "explanation": "The ticket expires after the final service that evening. The text explicitly requires a new ticket on Sunday."
              },
              {
                "n": 9,
                "prompt": "Day tickets can be bought with a bank card on board a bus.",
                "key": [
                  "FALSE"
                ],
                "explanation": "Drivers accept cash only. Card payment is available at machines at some stops."
              },
              {
                "n": 10,
                "prompt": "Buying a day ticket from the driver costs the same as using a machine.",
                "key": [
                  "TRUE"
                ],
                "explanation": "The buying instructions specify the same ticket at the same price."
              },
              {
                "n": 11,
                "prompt": "There is a limit of two folded pushchairs on each bus.",
                "key": [
                  "NOT GIVEN"
                ],
                "explanation": "The text states the charge for carrying a folded pushchair, but gives no capacity limit."
              },
              {
                "n": 12,
                "prompt": "A parent with one day ticket can take two four-year-olds free of charge.",
                "key": [
                  "TRUE"
                ],
                "explanation": "The exception for two children under five applies to both four-year-olds."
              },
              {
                "n": 13,
                "prompt": "On market Saturdays the temporary stop outside the library serves buses going in one direction only.",
                "key": [
                  "FALSE"
                ],
                "explanation": "The notice moves services in both directions to the temporary stop."
              },
              {
                "n": 14,
                "prompt": "The flower market will move to a new site next month.",
                "key": [
                  "NOT GIVEN"
                ],
                "explanation": "The duration of the bus diversion is stated. The market’s future location is unspecified."
              }
            ]
          }
        ]
      },
      {
        "title": "Working at Foxwell Costume Hire",
        "paragraphs": [
          {
            "label": "Your first returns shift",
            "text": "The public counter opens half an hour after the delivery van arrives. Use that half hour to sort the costumes brought back from theatres. You will work in pairs for your first week. One person handles the garments while the other enters the details on the shop tablet. Swap jobs after the morning break, even if you still have a few items left on your rail."
          },
          {
            "label": "Before you unpack",
            "text": "Each company packs its costumes in numbered crates. Use the driver’s list to check that every crate has arrived. If a number is missing, ring the dispatcher immediately. The driver has no access to the loading records and may already be on the way to another customer. Keep empty crates by the goods door for collection."
          },
          {
            "label": "Identifying items",
            "text": "You may find a name stitched inside a jacket or written on a strip of tape. This identifies the actor who wore it, and the same jacket can be used by several companies in a season. For our records, copy the barcode from the permanent white label inside the garment. Enter it by hand if the scanner is unavailable."
          },
          {
            "label": "Checking pockets",
            "text": "Put anything left in a pocket in a separate envelope marked with the name of the theatre and the date. Envelopes containing money or jewellery go straight into the safe. Put all the others in the basket under the counter. On Fridays a member of the office team contacts the theatres with a list of what has been found."
          },
          {
            "label": "Repairs and cleaning",
            "text": "For a tear, take a photograph with the shop tablet before doing anything else. Include a ruler in the picture so that the repair team can see the size of the damage. Clothing that has come back damp should hang in the drying room. Do not pack it into a laundry bag with the rest of the order."
          },
          {
            "label": "Closing the order",
            "text": "When every garment has been accounted for, print two copies of the receipt. File one under the theatre’s name. The other travels with the next delivery to that company. The office handles any queries about charges, including the cost of repairs."
          },
          {
            "label": "Staff exchange scheme",
            "text": "From September, permanent employees can spend up to three days working in another department. A member of the fittings team might see how a buyer finds material for a particular period, for example. You need to have completed six months in your current post by the first day of your visit. Previous service in a different role here does not count towards the six months."
          },
          {
            "label": "Choosing a placement",
            "text": "Every host department posts a list of jobs on the staff noticeboard. Pick one that addresses a specific difficulty you have encountered in your own work. If you are unsure which job would help, speak to the named host before you apply. Applicants who list a whole department without identifying a job will be asked to revise their request."
          },
          {
            "label": "Agreeing dates",
            "text": "Your line manager must confirm in writing that your proposed dates allow for adequate cover at home. A conversation alone will not secure a place. Where two approved requests compete for the same dates and only one place is available, the department will give priority to the person who has never taken part. If neither has visited before, the earlier request will be accepted."
          },
          {
            "label": "During the visit",
            "text": "You will receive your usual pay. Travel to a different branch is covered up to the cost of a return bus fare. Keep all travel receipts until the finance team has paid your claim. If you borrow clothing from the host department, return it there at the end of each day."
          },
          {
            "label": "Back in your team",
            "text": "Arrange a demonstration for your colleagues within a fortnight of returning. Show one technique that could improve the way the team works. The training coordinator will send you a short questionnaire a month later. It asks whether anyone has adopted the technique and, if so, what difference it has made."
          }
        ],
        "groups": [
          {
            "kind": "table",
            "title": "Processing theatre returns",
            "instruction": "Fill each gap using ONE WORD from the returns instructions.",
            "columns": [
              "Situation",
              "Action"
            ],
            "limit": 1,
            "items": [
              {
                "n": 15,
                "prompt": "A whole crate is unaccounted for — Call the ___ without delay.",
                "key": [
                  "dispatcher"
                ],
                "explanation": "The unpacking instructions direct staff to call the dispatcher about a missing crate.",
                "row": [
                  "A whole crate is unaccounted for",
                  "Call the ___ without delay."
                ]
              },
              {
                "n": 16,
                "prompt": "A scanner is out of use — Type in the ___ on the permanent label.",
                "key": [
                  "barcode"
                ],
                "explanation": "Identifying items requires manual entry of the barcode when scanning is unavailable.",
                "row": [
                  "A scanner is out of use",
                  "Type in the ___ on the permanent label."
                ]
              },
              {
                "n": 17,
                "prompt": "A silver necklace is left in a pocket — Place the labelled envelope in the ___.",
                "key": [
                  "safe"
                ],
                "explanation": "Checking pockets specifies the safe for envelopes containing jewellery or money.",
                "row": [
                  "A silver necklace is left in a pocket",
                  "Place the labelled envelope in the ___."
                ]
              },
              {
                "n": 18,
                "prompt": "A sleeve has been torn — Show a ___ alongside the damage in the photograph.",
                "key": [
                  "ruler"
                ],
                "explanation": "Repairs and cleaning requires a ruler to indicate the scale of a tear.",
                "row": [
                  "A sleeve has been torn",
                  "Show a ___ alongside the damage in the photograph."
                ]
              },
              {
                "n": 19,
                "prompt": "An item is still wet — Hang it in the ___ room.",
                "key": [
                  "drying"
                ],
                "explanation": "Damp clothing is hung in the drying room before it is packed.",
                "row": [
                  "An item is still wet",
                  "Hang it in the ___ room."
                ]
              },
              {
                "n": 20,
                "prompt": "An order is complete — Produce a duplicate of the ___.",
                "key": [
                  "receipt"
                ],
                "explanation": "Closing the order requires two copies of the receipt, one for the file and one for the theatre.",
                "row": [
                  "An order is complete",
                  "Produce a duplicate of the ___."
                ]
              }
            ]
          },
          {
            "kind": "endings",
            "title": "Applying for an exchange",
            "instruction": "Complete each sentence with the most suitable ending, A–G.",
            "options": [
              "must revise the application.",
              "may count time spent in a previous role.",
              "has to obtain written approval for the dates.",
              "must have held the present job for a minimum period.",
              "will receive a place automatically.",
              "can ask the host for advice in advance.",
              "takes precedence over someone who has already been on an exchange."
            ],
            "items": [
              {
                "n": 21,
                "prompt": "To meet the requirement concerning length of service, a permanent employee",
                "key": [
                  "D"
                ],
                "explanation": "Staff exchange scheme sets a six-month minimum in the current job by the start of the visit."
              },
              {
                "n": 22,
                "prompt": "An applicant who has left out the required job details",
                "key": [
                  "A"
                ],
                "explanation": "Choosing a placement requires applicants who omit the job to revise their request."
              },
              {
                "n": 23,
                "prompt": "To secure a place, someone whose manager has only agreed verbally",
                "key": [
                  "C"
                ],
                "explanation": "Agreeing dates requires the manager’s confirmation in writing."
              },
              {
                "n": 24,
                "prompt": "When two approved applicants want the last place on the same dates, a newcomer to the scheme",
                "key": [
                  "G"
                ],
                "explanation": "A first-time participant is given priority over a previous participant. Order of application decides between two newcomers."
              }
            ]
          },
          {
            "kind": "short",
            "title": "During and after the exchange",
            "instruction": "Answer each question using NO MORE THAN THREE WORDS from the staff exchange text.",
            "limit": 3,
            "items": [
              {
                "n": 25,
                "prompt": "What documents must employees keep until their travel expenses are repaid?",
                "key": [
                  "travel receipts",
                  "receipts",
                  "all travel receipts"
                ],
                "explanation": "During the visit asks staff to keep their travel receipts until the finance team pays."
              },
              {
                "n": 26,
                "prompt": "What event should returning employees organise for their own colleagues?",
                "key": [
                  "a demonstration",
                  "demonstration"
                ],
                "explanation": "Back in your team requires a demonstration within a fortnight."
              },
              {
                "n": 27,
                "prompt": "Who sends out the questionnaire about the results of the exchange? Give the full job title.",
                "key": [
                  "training coordinator",
                  "the training coordinator"
                ],
                "explanation": "The final paragraph gives the full job title as training coordinator. The word coordinator alone omits the type of work."
              }
            ]
          }
        ]
      },
      {
        "title": "The path at the edge of the picture",
        "paragraphs": [
          {
            "label": "A",
            "text": "In a photograph of the seaside town of Port Ellin taken some time before the First World War, forty members of a cycling club pose in front of the winter gardens. A boy, evidently too late to join the group, is running up a bank at the far right. When archivist Mira Lane bought the postcard at a market, it was the boy who caught her eye. She grew up in a flat above a shop on that very bank. As a child she had been obliged to walk an enormous rectangle round three streets to reach the gardens. Here, apparently, was a child going straight up the hill. In the small triangle between his feet she could just make out a strip of pale earth. Had there once been a quicker way home? Her mother could remember a fence running the length of the gardens, with a single gate facing the road. The only maps Lane had seen showed a blank space between her old street and the waterfront."
          },
          {
            "label": "B",
            "text": "The town library held several thousand local postcards. Searching its computer for the name of the bank turned up exactly two, both showing the view from the summit. Lane tried asking a different question. What might a visitor have wanted to photograph from a position that put the slope somewhere in the frame? She went down to the waterfront with a cardboard rectangle cut to the proportions of a postcard. Looking through it from the pier, she could put the bandstand in the middle and still see the bottom of the bank. From the boating lake, most of the hillside appeared behind the fountain. Back at the library she ordered every view of those two attractions. By lunchtime she had found eleven pictures in which a narrow line ran diagonally up the bank."
          },
          {
            "label": "C",
            "text": "Arranging the pictures in order proved less straightforward. One, posted in 1936, showed a row of bathing huts known to have blown away in a storm in 1921. Printers had continued to sell the view for years. Even the name of the publisher was a poor guide, since firms that closed often sold their negatives to competitors. Lane turned her attention to the houses along the skyline. The council kept a register of completed building work, with dates for such modest improvements as the addition of a second chimney. One house had acquired a balcony in 1912 and lost it when a new wing went up in 1917. With the aid of a magnifying glass, Lane could assign four markedly different views to that five-year interval. In each, the pale line was visible all the way to the top."
          },
          {
            "label": "D",
            "text": "At this point the library invited people to bring in family photographs. One visitor arrived with something rather different. In a school exercise book, her grandfather had kept a careful account of the errands he ran for a grocer in the summer of 1914. Each entry gave a customer’s address, the goods delivered and the route taken. Several specified “up the grass steps”. The slope looked smooth in all the postcards. Then a gardener pointed out that shallow steps cut across a steep hillside might be almost invisible from below. On a wet afternoon the three of them walked the line with a long wooden straightedge. Beneath the grass they felt a succession of level ledges, just wide enough for a pair of boots."
          },
          {
            "label": "E",
            "text": "News of the steps brought a tempting offer. A firm of landscape designers would draw up a plan to put them back, free of charge. Pictures of a smart new staircase appeared in the local paper. For Lane there was one detail to settle first. Where exactly had the steps led? On the oldest postcard the line seemed to meet the gardens at the main gate. A surveyor who volunteered to plot the route found that, seen from the pier, two points a considerable distance apart appeared to touch. He lined up three surviving buildings in a photograph taken from the east. The path ended at a small door in the boundary wall, well short of the gate. The building beyond the door had since become a private house. The owner’s kitchen occupied the site of the old passage. Even if the staircase were built, walkers would have to retrace their steps to get out again. For a visitor hoping to reach the gardens, it would be a rather spectacular dead end. The proposed staircase was quietly dropped."
          },
          {
            "label": "F",
            "text": "Meanwhile, a class at the local secondary school had been marking on a street plan the routes pupils actually followed to school. When their teacher showed them Lane’s collection, they set out to make a record that would be more useful to a future researcher. Each group photographed a shortcut from both ends, wrote the date directly on the print and drew arrows on a plan to show where the photographer had stood. They also asked a regular user what would make them choose a different route. The answers surprised the class. One alley that saved barely a minute was popular because it passed a bakery with a warm air vent. A much faster route across a car park was deserted on Fridays, when a long queue formed outside a fish stall."
          },
          {
            "label": "G",
            "text": "The new photographs now occupy a slim drawer in the library. They cost very little to produce and, unlike the postcards, are unlikely to attract collectors. To my mind, looking after this drawer is as important a task for the town as caring for its handsome collection of early views. It is easy to persuade people to photograph a street on the day a cinema comes down. It takes rather more imagination to record the unremarkable journey to buy a loaf while the cinema is still standing. When I last visited, a pupil was slipping a second print behind a picture of the alley. The bakery had moved to a larger shop and the warm air had stopped. She intended to come back in winter to see whether anyone still went that way."
          }
        ],
        "groups": [
          {
            "kind": "headings",
            "title": "List of headings",
            "instruction": "Select the best heading for each paragraph, A–G. Two headings will remain unused.",
            "options": [
              "A record made for the benefit of later investigators",
              "An unexpected clue in the corner of a photograph",
              "The case for preserving evidence of ordinary routines",
              "An argument over who should pay for the work",
              "A written account helps reveal the shape of a path",
              "A new way of searching a picture collection",
              "The disappearance of a much-loved building",
              "A mistake about a destination changes a proposal",
              "Small alterations to buildings help establish dates"
            ],
            "items": [
              {
                "n": 28,
                "prompt": "Paragraph A",
                "key": [
                  "ii"
                ],
                "explanation": "A boy at the edge of the cycling photograph suggests a shortcut the archivist never knew."
              },
              {
                "n": 29,
                "prompt": "Paragraph B",
                "key": [
                  "vi"
                ],
                "explanation": "Lane identifies photographed attractions that would bring the bank into view, then searches by those attractions."
              },
              {
                "n": 30,
                "prompt": "Paragraph C",
                "key": [
                  "ix"
                ],
                "explanation": "Building records and features such as a balcony provide dates when postmarks and publishers cannot."
              },
              {
                "n": 31,
                "prompt": "Paragraph D",
                "key": [
                  "v"
                ],
                "explanation": "A delivery record mentions grass steps. The visitors then trace level ledges on the hillside."
              },
              {
                "n": 32,
                "prompt": "Paragraph E",
                "key": [
                  "viii"
                ],
                "explanation": "A closer look places the old exit at a private kitchen rather than the main gate, undermining the plan for a staircase."
              },
              {
                "n": 33,
                "prompt": "Paragraph F",
                "key": [
                  "i"
                ],
                "explanation": "Students document the direction, date and use of each route so that later investigators can interpret their photographs."
              },
              {
                "n": 34,
                "prompt": "Paragraph G",
                "key": [
                  "iii"
                ],
                "explanation": "The writer argues for keeping a record of everyday activity, using the alley as an example."
              }
            ]
          },
          {
            "kind": "single",
            "instruction": "Choose the best answer, A, B, C or D.",
            "items": [
              {
                "n": 35,
                "prompt": "What was the purpose of Lane’s cardboard rectangle?",
                "key": [
                  "C"
                ],
                "explanation": "In B she tests which views of the usual attractions would include the slope.",
                "options": [
                  "To measure the distance between two landmarks",
                  "To isolate the boy in a copy of the first photograph",
                  "To work out what would fit in a typical postcard view",
                  "To compare the shapes of photographs from two printers"
                ]
              },
              {
                "n": 36,
                "prompt": "What did the picture of the bathing huts demonstrate?",
                "key": [
                  "A"
                ],
                "explanation": "C dates the loss of the huts to 1921, fifteen years before the card was posted.",
                "options": [
                  "A photograph could be much older than the message sent with it.",
                  "The storm had left some buildings along the shore undamaged.",
                  "Postcard printers had begun adding missing features by hand.",
                  "Local reports of the storm had given the wrong year."
                ]
              },
              {
                "n": 37,
                "prompt": "Why did the path appear to reach the main gate in an early view?",
                "key": [
                  "D"
                ],
                "explanation": "E explains that the angle from the pier made two distant points appear to coincide.",
                "options": [
                  "A gate was moved when the wall was rebuilt.",
                  "The photographer had labelled the wrong entrance.",
                  "There had been two routes up the slope at the time.",
                  "The position of the camera concealed a gap between two places."
                ]
              }
            ]
          },
          {
            "kind": "ynng",
            "instruction": "Compare each statement with the writer’s views. Choose YES if the writer agrees, NO if the writer disagrees, or NOT GIVEN if the writer’s view is missing.",
            "items": [
              {
                "n": 38,
                "prompt": "The town should attach less importance to the pupils’ photographs than to the collection of early views.",
                "key": [
                  "NO"
                ],
                "explanation": "In G the writer considers caring for both collections equally important."
              },
              {
                "n": 39,
                "prompt": "It takes more imagination to document an everyday trip than to record a conspicuous change in the street.",
                "key": [
                  "YES"
                ],
                "explanation": "G contrasts the effort of recognising an ordinary journey as worth recording with the obvious interest of a demolition."
              },
              {
                "n": 40,
                "prompt": "The pupils should make an audio recording of each interview to accompany their photographs.",
                "key": [
                  "NOT GIVEN"
                ],
                "explanation": "F reports what route users said. The writer does not recommend a method for recording their interviews."
              }
            ]
          }
        ]
      }
    ],
    "writing": [
      {
        "min": 150,
        "prompt": "You recently helped at a weekend event in your town. A volunteer you met there lent you an item of clothing. You took it home by mistake and have just discovered that it is damaged.\n\nWrite a letter to the volunteer. In your letter\n• remind the volunteer how you met and why you borrowed the item\n• explain what has happened to it\n• suggest how you could put things right.\n\nYou do not need to include any addresses. Begin your letter as follows.\n\nDear Sam,"
      },
      {
        "min": 250,
        "prompt": "Some people think that towns should provide a free place where residents can borrow tools and household equipment. Others believe that public money would be better spent teaching people how to repair the things they already own.\n\nDiscuss both views and give your own opinion.\n\nSupport your ideas with reasons and examples from your knowledge or experience."
      }
    ]
  };
  globalThis.Bellhaven = harbour => {
    const listening = harbour.listening.map((part,i) => i !== 2 ? part : ({
      ...part, groups:part.groups.map(g => g.items[0].n === 26 ? {...g,kind:'select'} : g)
    }));
    return {...source, listening, speaking:harbour.speaking};
  };
})();
