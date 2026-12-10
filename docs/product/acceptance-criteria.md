# Pigeon v1: acceptance criteria

The prototypes in `design/prototypes/` show exactly how each screen looks and what it says; where a criterion and a prototype differ, the criterion wins.

There are 125 criteria. They are grouped by persona, then by track: the job that persona comes to Pigeon to do. Each track opens with why it matters: what goes wrong for that person if it fails. The last section, Q-1 to Q-11, is not a track: it applies to every screen in every track. Where a criterion is silent, decide the way that person would want.

## The people

| Persona | Who they are | What they need from Pigeon |
| --- | --- | --- |
| **Wren Castellanos** | Head of customers at Bird Seed, a time-tracking app. Runs support every day. Owns the workspace. | One inbox for everything, Ami doing the first pass, full control of what Ami may do alone, and a bill with no surprises. |
| **Kwame Oyelaran** | Founding engineer at Bird Seed. Opens Pigeon a few times a week. | To see which problems hurt the most customers, link them to GitHub, and have customers told when the fix ships. |
| **Nell Abara** | A Bird Seed customer at Fieldnote Studio. Writes by email. | A fast, correct answer, and her money back when Bird Seed made a mistake. |
| **Viktor Elmgren** | A Bird Seed customer at Tidewater Partners. Has a contract question. | A person, not a bot, for anything about contracts or money. |
| **A chat visitor** | Someone reading Bird Seed's help pages. Never signs in. | An answer in the chat, and a person one tap away. |
| **A prospect** | Someone at another software company, deciding whether to try Pigeon. | To understand Pigeon quickly and start free. |

The Bird Seed team is Wren Castellanos (Head of customers), Marisol Achterberg (CEO, co-founder), Ingrid Halvorsen (CTO, co-founder), Kwame Oyelaran (Founding engineer) and Teo Banks (Founding designer).

---

## Prospect

### Track 1: Learn what Pigeon is

*Why it matters:* A prospect gives the home page a minute. If it's slow, broken or vague, they never press "Start free", and nothing else in this file gets used.

1. **P-1** Open the home page without signing in. It matches the home page in the visit prototype, word for word, with the heading "The best (and quirkiest) way to manage support for small teams." and the buttons "Start free" and "Sign in", except where the open-source launch changes it: the hero, Flocks and Ami sections show real product screens from the seeded workspace in place of the drawn collage, the eyebrow reads "The open-source shared inbox for software teams", the hero's second button is "Self-host it", the team section is replaced by an "Open source" section linking to the code and the docs, and the pricing section offers Hosted and Self-hosted, both free (P-7).
2. **P-2** The home page loads in full even when the app's database and every connected service are down.
3. **P-3** Signed in, the home page is the same page, except that the header offers "Open Pigeon", which goes to the inbox.
4. **P-4** Open the changelog. It shows the published entries, newest first, as in the visit prototype. It is the same whether or not you are signed in. Nobody can edit it from the app.
5. **P-5** On a phone (390 px wide) the home page and changelog read well, with a menu in place of the header links and no sideways scrolling.
6. **P-6** Press "Start free". It goes to "Sign in to Pigeon", where a new person can create a workspace (track 2).
7. **P-7** The pricing section shows two plans, both free, and no paid plan. Hosted is free, with 100 conversations a month handled by Ami on Pigeon's model and unlimited with the workspace's own AI key; "Start free" goes to "Sign in to Pigeon" (P-6). Self-hosted is free, deployed to your own Vercel account with your own AI key; "Read the self-hosting guide" opens the guide in Pigeon's public repository, as does "Self-host it" in the hero.
8. **P-8** "Privacy" and "Terms" in the website's footer open the privacy page ("Your data, plainly.") and the terms page ("The short version."), word for word as in the visit prototype, signed in or out. The plans and prices on the terms page match the home page's pricing section (P-7), and Billing's once track 9 moves to the same plans.
9. **P-9** A website address that doesn't exist shows "This page flew off." with "Go to the home page" and "See the changelog", in the website's own header and footer, as in the visit prototype.

---

## Wren Castellanos, Head of customers

### Track 2: Sign in and set up a workspace

*Why it matters:* This is Wren's first minute with Pigeon. A sign-in that fails, a screen that reveals who has an account, or a setup that lets Ami send before she says so, and she won't trust anything that follows.

10. **W-1** On "Sign in to Pigeon", type an email and press "Send link". The screen says "Check your email" and names the address. One email arrives, "Your sign-in link for Pigeon", from "Pigeon <hello@trypigeon.app>", as in the emails prototype.
11. **W-2** The link signs you in once, for 15 minutes. Opened a second time, or after 15 minutes, it shows "That link has expired" with a way to send a new one. The link never appears in the address bar after you land.
12. **W-3** Asking for a link for an address Pigeon has never seen gives exactly the same screen and the same email, so nobody can tell which addresses have accounts.
13. **W-4** "Continue with Google" signs you in with your Google account, asking Google only for your name and email address.
14. **W-5** The first person from a company signs in with a work address (ops@acme.example) and a new workspace named "Acme" is created, with them as its only team member. They land on setup. Someone signing in with a personal address (sam@gmail.com, outlook.com and so on) gets "Sam's workspace", not one named after the mail provider.
15. **W-6** Setup has four steps, as in the first-run prototype: "Your inbox", "Pigeonholes", "Connectors" and "The leash". It says "Ami won't send a single reply until you say so." You can go back a step, skip steps 1 and 3, and pick up where you left off after reloading.
16. **W-7** Step 1: type a support address and connect Gmail. Google asks only to read and send mail. A badly formed address shows "Enter an email address, like name@example.com." and does not open Google.
17. **W-8** Step 2 shows the eight built-in pigeonholes (Bug, Billing, How-to, Feature request, Urgent, Needs a human, Kind words, Shooed) with their descriptions, and Ami's read of the recent mail when Gmail is connected.
18. **W-9** Step 4, "The leash", sets each pigeonhole's autonomy: Draft only, Ask first or Send. Pressing "Release Ami" finishes setup with "All set" and "Ami is in the air.", then "Open the inbox". Before release, Ami sorts new messages but sends nothing.
19. **W-10** Signed out, every app page sends you to sign in. Signed in, with setup not finished, every app page sends you to setup. "Replay setup" in the account menu (Menu on a phone) opens setup again without losing anything.
20. **W-11** Signing out from the account menu (Menu on a phone) ends the session. Going back in the browser does not show the inbox.

### Track 3: Work the inbox

*Why it matters:* Wren lives in this screen all day. If a count is wrong or a conversation goes missing, a customer waits, and she stops trusting the inbox.

21. **W-12** Open the inbox. The sidebar and the list match the answer prototype: Inbox 61, Flocks 3, Ami "6 drafts", Connectors "6 of 6", the pigeonholes with their counts (Bug 12, Billing 7, How-to 23, Feature request 9, Urgent 2, Needs a human 3, Kind words 5, Shooed 64), and the conversations newest first.
22. **W-13** Shooed conversations (spam and cold pitches) never appear in the main inbox. They are only in the Shooed queue.
23. **W-14** Open the Billing queue. It shows "7 open" and the filters "All", "Needs you", "Ami handled", "Snoozed" and "Done". Each filter shows the right rows, and the counts agree with the sidebar.
24. **W-15** Each row shows the customer, the time, the subject, the start of the message and a status chip ("Ami drafted", "Needs you", "Sent by Ami", "Sent by Wren").
25. **W-16** Open a conversation. You see the subject, the pigeonhole chip, "Sorted by Ami, 98% sure", who it is assigned to, the whole thread with each message's channel ("via Gmail", "via Slack", "via chat"), and the customer's details: company, plan, customer since, and number of conversations.
26. **W-17** Snooze a conversation. It leaves the queue and its count, and comes back when the snooze ends. Mark one done. It leaves the queue, and from the Done filter it can be reopened.
27. **W-18** Move a conversation to another pigeonhole. It moves, both counts change at once, and Ami's activity log records who moved it.
28. **W-19** Find: type "charged" and Nell Abara's conversation is found. A pigeonhole name finds the pigeonhole. Text found nowhere shows "No matches". Find never shows another workspace's conversations. On a phone, Find opens the Find sheet, and Enter goes to the matches.
29. **W-20** Counts and lists stay current without reloading: when a message arrives or a teammate acts, the screen catches up within a few seconds.
30. **W-21** On a phone, the inbox becomes a list, then a conversation, in the phone frame Q-7 describes, as in the phone states of the answer prototype. Snooze and Move open as sheets from the bottom, with the same choices as the desktop menus.

### Track 4: Answer with Ami

*Why it matters:* This is where Ami touches customers and money. One wrong refund, one reply nobody approved or one message sent twice, and Wren turns Ami off.

31. **W-22** Open Nell Abara's "I was charged twice this month". Under her message, "What Ami checked" lists what Ami found: in Stripe, two charges of $58.00 on Nov 3, the second a retry; in Notion, the refund policy page. Each fact links to its source.
32. **W-23** Ami's draft is ready, says it was written for Billing ("Billing is set to Ask first"), and offers a $58.00 refund that Wren can tick or untick.
33. **W-24** Press "Approve and send". The draft becomes "Sent, and the refund is on its way" with "Undo" for 10 seconds. Nothing reaches the customer during those 10 seconds. Afterwards the reply goes out from "Ami at Bird Seed" in Nell's email thread, and the refund appears in Stripe.
34. **W-25** Press "Undo" within the 10 seconds. Nothing is sent and nothing is refunded, and the draft is back as it was.
35. **W-26** Edit the draft before approving. What is sent is the edited text, and the log says Wren edited Ami's draft.
36. **W-27** Press "Take it from here". Ami's draft and refund are set aside, and an empty composer opens: "Your reply to Nell", "Sends from Wren, not from Ami." The reply goes out under Wren's name after its 10 seconds.
37. **W-28** Autonomy decides who sends. At **Draft only**, Ami drafts and only a person can send, as themselves. At **Ask first**, Ami drafts and sends after one tap of approval. At **Send**, Ami sends alone and it shows "Sent by Ami".
38. **W-29** Ami never refunds more than the Stripe connector allows ($200), never refunds without a person's approval, and never discusses prices, contracts or legal matters. Those always go to a person, whatever the autonomy level.
39. **W-30** When Ami is less than 60% sure where a message belongs, it does not draft. The conversation shows "Needs you" with "Sorted by Ami, {n}% sure" so a person decides.
40. **W-31** If sending fails (Gmail refuses it), the draft comes back with "The reply was not sent" and "Gmail did not accept it. Try again." Nothing is shown in the thread as sent.
41. **W-32** Two teammates approve the same draft at the same moment. The reply is sent once, and the second person sees "That can't be done now".
42. **W-33** If Ami's AI model is down, messages still arrive and land in the inbox. They show "Needs you", and Ami catches up when the model is back. Nothing is lost.

### Track 5: Take over from a handoff

*Why it matters:* These are the conversations that can cost Bird Seed a contract or a customer. Wren needs the whole picture on one screen, and must never find that Ami said something it shouldn't have.

43. **W-34** Open Needs a human: 3 open, "Ami stepped back from these, and says why." Each row has a reason chip: "Contract question", "Upset twice", "Legal and security".
44. **W-35** Open Viktor Elmgren's "Changing our renewal terms". It shows that Ami sent him a holding reply a minute after his message, promising a reply today, and "Promised a reply today" shows in the header.
45. **W-36** The handoff note for Wren gives "The rule" that made Ami step back, "The facts" (Studio plan, 12 seats, $348 a month, renews December 1) and "Worth knowing", as in the handoff prototype.
46. **W-37** "Write the reply" opens an empty composer that sends as Wren. "Ask Ami for a starting point" fills it with a draft to edit. If Ami cannot help (model down or Ami paused), it says so and the composer still works.
47. **W-38** "Loop in Marisol" (Ami's suggestion, because Marisol handled the last two-year deal) marks her as looped in on the conversation. Nobody is emailed. The log records it.
48. **W-39** After Wren replies, the conversation stays in Needs a human, marked "Sent by Wren", until she marks it done.
49. **W-40** A customer who writes angrily a second time, or asks for a person, goes to Needs a human with a holding reply that names who will answer.

### Track 6: Tune Ami and the pigeonholes

*Why it matters:* Wren lets Ami do more only when she can see everything it did and stop it at once. The activity log and "Pause Ami" are what make her willing to loosen the leash.

50. **W-41** Open the Ami screen. It shows today's numbers: 38 answered alone, 14 drafted for a person to approve, 6 handed to a human with notes, and a typical first reply of 2 minutes. Below them is the activity log, newest first.
51. **W-42** Every action Ami or a person takes on a conversation (sorted, drafted, sent, approved, edited, undone, refunded, moved, handed off, flock matched) adds one line to the activity log, saying who did it. Lines are never edited or removed.
52. **W-43** "Pause Ami". Within a few seconds every screen shows "Ami is paused" and "Messages are still sorted, and nothing is drafted or sent." "Resume Ami" brings it back.
53. **W-44** House rules on the Ami screen: Wren adds a rule in plain words ("Never offer a discount.", one sentence, up to 200 characters, at most 20 rules) and removes one, with "Undo" for a few seconds. Ami follows the new rules from the next message on.
54. **W-45** Open Pigeonholes settings. Each pigeonhole shows its description, who it goes to and its autonomy level. Changing the description changes how Ami sorts new messages.
55. **W-46** Edit Billing: change its owner and level. The change takes effect on the next message, and the log records it.
56. **W-47** Add a pigeonhole, "Partnerships", owned by Marisol. It is added last with its own color and inbox queue, starting at Draft only. A name that is taken (in any case or spacing) is refused with "Another pigeonhole has that name. Pick a different one."
57. **W-48** Pigeonholes cannot be deleted, merged or reordered in v1. Conversations Ami puts in Shooed never reach the inbox, and nothing is ever sent to their senders.
58. **W-49** Rename the workspace from the account menu (Menu on a phone). The new name shows everywhere at once.

### Track 7: Connect the tools

*Why it matters:* Wren is handing Pigeon the keys to Bird Seed's mail, Slack, money and documents. Each connector must do exactly what its card says and nothing more, or she won't connect it.

59. **W-50** Open Connectors. It shows three groups, as in the connect prototype: Incoming messages (Gmail, Slack, Chat widget), Context for replies (Stripe, Notion, and Sentry marked "Coming soon") and Issue tracking (GitHub, and Linear marked "Coming soon"). The count reads "6 of 6".
60. **W-51** Each connected card says exactly what Pigeon may do there, for example "support@birdseed.example / read, send" or "Bird Seed, test mode / read charges / refund up to $200".
61. **W-52** Connect Gmail with the real support address. New email to that address appears in the inbox within a minute, and replies go out from it in the same email thread.
62. **W-53** Connect Slack. Pigeon asks Slack only for what it needs. Messages in shared customer channels become conversations, and replies post back in the same thread. Saying no on Slack's page shows "Slack was not connected. Nothing was read."
63. **W-54** Connect Stripe with a test account. A live Stripe account is refused with "That Stripe account is live. Connect a test account." Pigeon only reads a customer's charges, subscriptions and invoices, and only makes the refunds a person approved.
64. **W-55** Connect Notion. The card shows the number of pages shared and when they were last synced. Pigeon never changes anything in Notion.
65. **W-56** Connect GitHub for one repository. Pigeon may comment on issues and read pull requests, and nothing else.
66. **W-57** Chat widget: "Manage" shows a one-line snippet to copy ("Copy snippet" turns into "Copied") and the list of sites allowed to show the chat. Wren can add and remove sites.
67. **W-58** Disconnect any connector. Its card goes back to "Not connected" and the count drops. Every past conversation, fact and log line stays.
68. **W-59** When a provider stops accepting Pigeon (access revoked or expired), the card shows "Needs attention" with a button to connect it again, and the sidebar count drops.

### Track 8: Build the team

*Why it matters:* Wren can't take a day off unless her teammates can do everything she does. And one company seeing another company's customers would end Pigeon.

69. **W-60** Open Team. It shows the five team members with their job titles and addresses, and "Invite a colleague".
70. **W-61** Invite new@birdseed.example. An invitation email arrives, the invitation is listed, and opening the link joins Bird Seed's workspace with one click. Inviting someone already on the team, or an address that is not an email, is refused with a clear message, as in the team prototype.
71. **W-62** A teammate sees the same inbox, pigeonholes and flocks as Wren, and can do everything Wren can, except manage billing (track 9).
72. **W-79** The invitation email, "Wren Castellanos invited you to Bird Seed on Pigeon", matches the emails prototype. Its link opens "Join Bird Seed on Pigeon", which names who invited you and the address the invitation is for, with "Join Bird Seed" and "Join with Google". A link already used, or past its expiry, shows "This invitation can't be used", names who to ask for a new one, and offers "Already joined? Sign in".
73. **W-63** People in another workspace never see anything of Bird Seed's, by any screen, link or search, and the other way round.

---

### Track 9: Pay for Pigeon

*Why it matters:* Wren pays for Pigeon out of a small company's budget. A surprise charge, a confusing bill, or a customer's message lost at a plan limit, and she stops trusting Pigeon with anything else.

The billing prototype shows the Billing page in every state below. The answer prototype shows the inbox notices (W-66, W-67, W-71, W-74), the team prototype shows inviting on each plan (W-68, W-72), and the emails prototype shows every billing email (W-71, W-73, W-74).

74. **W-64** Open "Billing" from the account menu (Menu on a phone). It shows the plan, the seats in use, the price a month, the date and amount of the next payment, the card on file (its brand and last four digits only) and every past invoice. Bird Seed is on Flock: 5 seats, $145.00 a month, a card ending 4242, and a paid invoice for each of the last three months. Plans lists Fledgling, Flock and Airforce. "Let's talk" for Airforce, here and on the home page, opens an email to hello@trypigeon.app with the subject "Airforce".
75. **W-65** A new workspace starts on Fledgling, free, and nobody is asked for a card. Billing shows "Fledgling", the conversations used this month out of 100, and the seats used out of 2.
76. **W-66** On Fledgling, when 80 of the month's 100 conversations are used, the team sees a notice saying how many are left and the day the count starts again, with "Try Flock free for 14 days".
77. **W-67** On Fledgling, past 100 conversations in a month, every new message still arrives in the inbox. Nothing is lost or hidden. Ami doesn't sort or draft new conversations until the count starts again on the first of the month or the workspace moves to Flock, and the inbox says so in one line.
78. **W-68** On Fledgling, inviting a third person is refused before any email is sent, with "Fledgling includes 2 seats. Try Flock to invite more."
79. **W-69** Press "Try Flock free for 14 days" in Billing or a notice. Flock starts at once with no card, and Billing shows "Flock trial", the days left and the day it ends. A workspace gets one trial.
80. **W-70** Press "Add a card". It opens the payment provider's secure page, which shows the plan, the seats, the total a month and the date of the first payment before anything is paid. Pigeon never receives or stores the card number. After paying, Billing says "Card added", names the card, and gives the first payment's amount and date.
81. **W-71** Three days before a trial ends without a card, the workspace owner gets an email ("Your Flock trial ends on December 1") and the team sees "3 days left in your Flock trial." with "Add a card". When it ends without a card, the workspace goes back to Fledgling. Nothing is deleted and no message is lost. Everyone can still read everything, but only two seats can reply or change settings: the owner and the person who joined first. The rest see "Your team is over Fledgling's 2 seats" until Flock is back.
82. **W-72** On Flock, inviting a person says, before the invitation is sent, that the price goes up by $29.00 a month and what the new total is. When they join, Billing says who joined, the new seat count and the next payment's new amount, and that there is no charge for the rest of this month. An invitation nobody accepts costs nothing.
83. **W-73** Every payment makes an invoice. Billing lists each one with its date, amount and status, and each opens as a receipt ("Receipt for November 18") with the plan and seats, amount, status, card, date and who was billed, and "Download receipt". The workspace owner also gets each receipt by email ("Your Pigeon receipt for November 18").
84. **W-74** When a payment fails, the workspace owner gets an email and the team sees "Your last payment didn't go through." with "Update card". Pigeon keeps working while the payment is tried again for 14 days. When the owner updates the card, the payment is tried at once: when it goes through, Billing says "Payment went through" and the invoice shows the day it was paid. If it still hasn't been paid, the workspace goes back to Fledgling as in W-71.
85. **W-75** "Cancel Flock" asks for confirmation and says the day Flock ends. Flock runs to the end of the period already paid, then the workspace goes back to Fledgling as in W-71. Until that day, the cancellation can be undone from Billing. From that day, Billing says "Flock ended on" the date, names who can still reply, keeps the card for when Flock starts again, and offers "Start Flock again".
86. **W-80** "Change card" opens the payment provider's secure page. Back in Billing, "Card changed" names the new card's brand and last four digits and the next payment it will pay. Pigeon never receives or stores the card number.
87. **W-76** Every team member can see the plan and the seats. Only the workspace owner can see invoices and the card, add or change a card, start the trial or cancel. Everyone else sees that the owner manages billing, and who that is.
88. **W-77** No money moves until a person confirms the amount. Every amount on screen, in emails and on receipts matches what the payment provider charged, to the cent. The demo workspace and every test use the provider's test mode, so no real card is ever charged.
89. **W-78** Billing on a phone (390 px wide) shows everything above with no sideways scrolling, and the payment provider's page works there too.

### Track 10: Tell Pigeon what should be different

*Why it matters:* Wren and her team will find rough edges. If there's nowhere to say so, or a note disappears, they stop telling Pigeon and start looking elsewhere.

90. **W-81** Open "Feedback" from the sidebar (Menu on a phone). It lists the team's notes, newest first, each with who wrote it, when, and its status ("Received", "Planned" or "Fixed"), as in the flock prototype, under "Checked a moment ago. It updates by itself." With no notes it says "No feedback yet." and "Say what should be different and it shows up here."
91. **W-82** "New note" opens "Tell the people who make Pigeon what should be different. Your team sees it here too." An empty note can't be sent. "Send note" puts it at the top as "Received", by its writer, "just now", and every teammate sees it there. Only the people who make Pigeon change a note's status. No other workspace sees Bird Seed's notes.

---

## Kwame Oyelaran, founding engineer

### Track 11: Turn complaints into fixes

*Why it matters:* Kwame's time is the scarcest at Bird Seed. Flocks tell him what to fix first, and Return flight means everyone who reported a problem hears back without anybody having to remember. A note sent twice, or to the wrong people, undoes the goodwill it was meant to earn.

92. **K-1** Open Flocks. It shows "In the air" ranked by how many people each problem is hurting: "Export to CSV fails on Safari" (41, linked to #212, Return flight armed), "Dark mode, please" (9, no issue yet) and "Login loop on mobile" (6, linked to #219). Under "Landed this month" are "Invoices missing the VAT number" and "Slack notifications arriving twice".
93. **K-2** A hunch banner reads "Ami has a hunch: 4 messages since this morning look like the same problem." "Make it a flock" creates the flock from those messages. "Not related" dismisses it with "Dismissed. The 4 messages stay separate.", and Ami never raises that hunch again.
94. **K-3** Ami raises a hunch only when at least 3 different customers describe the same problem.
95. **K-4** Open "Export to CSV fails on Safari". It shows the number of people and teams, a quote from each person, the linked issue and its progress, and the Return flight card.
96. **K-5** When a new customer writes about a problem that already has a flock in the air, Ami adds them to it. The count goes up once per person, not once per message.
97. **K-6** "Link an issue" on "Dark mode, please" links GitHub issue #number and shows its status. An issue number GitHub does not know is refused with "No issue has that number. Check it in GitHub, like #212."
98. **K-7** Once a flock has an issue, Return flight is armed: "Armed. The moment #212 ships, all 41 people get a personal note. Nobody has to remember." Kwame can switch it off and on, and each change is logged.
99. **K-8** Before anything is sent, the card shows a preview of the note a customer will get.
100. **K-9** When the pull request that fixes the issue is merged, the flock lands. Each person in it gets one personal note on the channel they used (email, Slack or chat), within a few minutes. Nobody gets two.
101. **K-10** With Return flight switched off, shipping the fix lands the flock and sends nothing.
102. **K-11** If some notes cannot be delivered, the flock says how many. The team can write once to just those people.
103. **K-12** Send an update to a whole flock with one message. Each person in it gets it once, from the sender's name, on the channel they wrote on and in their own thread.

---

## Customers

### Track 12: Nell writes by email

*Why it matters:* Nell was charged twice for one month. She should get her money back and an answer that reads like a person at Bird Seed wrote it to her, in the thread she started.

104. **C-1** Nell emails support@birdseed.example. Within a minute it is in Bird Seed's inbox, sorted into Billing, with Ami's draft and the facts it checked.
105. **C-2** Nell's reply arrives in her own email thread, from "Ami at Bird Seed" (or from a person's name when a person wrote it), and reads like a person wrote it to her.
106. **C-3** When Nell replies again, it joins the same conversation, not a new one.

### Track 13: Viktor needs a person

*Why it matters:* A contract question answered by a bot can cost Bird Seed the renewal. Viktor must hear quickly that a named person has it, and then hear from that person.

107. **C-4** Viktor emails about contract terms. Within a minute he gets a holding reply saying a named person will answer today. Ami says nothing about terms or prices.
108. **C-5** Wren's reply arrives in the same thread, from Wren.

### Track 14: A visitor uses the chat

*Why it matters:* The visitor is stuck on a help page. A fast answer keeps them. A dead end, or a chat that won't hand them to a person, sends them away.

109. **C-6** On Bird Seed's help page, the chat launcher opens a chat that matches the customer prototype: "Ami", "Bird Seed's AI agent. A person is one tap away.", the starter prompts and "Talk to a person".
110. **C-7** Ask "How do I export timesheets to CSV?" with How-to at Send. Ami answers in the chat within a few seconds, with "Thanks, that works" and "Talk to a person" under the answer.
111. **C-8** "Talk to a person" moves the chat to Needs a human. The visitor sees that a person will answer, and Wren's reply appears in the same chat.
112. **C-9** If the visitor left an email address and closes the page, the team's reply reaches them by email.
113. **C-10** The chat appears only on sites Bird Seed allowed. Anywhere else, or with no key, it shows "This chat is not set up" and accepts nothing.

### Track 15: A customer writes in Slack

*Why it matters:* Some customers live in Slack. Their answer belongs in the thread where they asked, not somewhere new they have to find.

114. **C-11** A customer writes in Bird Seed's shared Slack channel #fieldnote-studio. It becomes a conversation for their company, and the answer posts back in the same Slack thread.

---

## Everyone: the bar for every screen

*What good looks like:* a tester walks any track, on a laptop or a phone, and never hits a surprise, a dead end, a raw error or a word that isn't Pigeon's. The rules below are the floor, not the goal.

*How these are checked:* these eleven are not a track of their own and get no separate build or check. Every track's work meets them on its own screens before it counts as done, and every track's checker checks them there. Q-6's demo data and Q-7's app frame are built once, before any track, and every track uses them.

115. **Q-1** Every screen matches the prototypes: layout, components and words. Every color, font, size and spacing comes from a design system derived from the prototypes, as tokens. There are no shadows, no gradients, no icon-library icons and no dark theme.
116. **Q-2** Every screen works at 390 px wide with no sideways scrolling and touch targets at least 44 px. Every control can be reached and used by keyboard, with a visible focus ring.
117. **Q-3** Each screen has at most one filled (primary) button. Destructive actions always ask for confirmation first.
118. **Q-4** Every error a person can cause shows a short title and one line saying what to do next, such as "That can't be done now" / "Refresh to see where this stands." No raw error, code, stack trace or internal name ever shows.
119. **Q-5** Copy is in American English, with no em dashes. Words the product never uses (such as "ticket", "tag", "label", "chatbot", "AI assistant", "undefined") appear nowhere.
120. **Q-6** The Bird Seed demo workspace loads with every person, conversation, flock, count, amount and changelog entry shown in the prototypes, and it can be loaded or reset to that state in under 20 seconds. No secret, token or real customer data is shown on any screen, sent in any email, written to any log or kept in readable form.
121. **Q-7** Every signed-in page sits in the same frame as the answer prototype: the sidebar with its counts and "Feedback", the account menu (Team, Billing, Replay setup, Rename workspace, Sign out) and the page title. On a phone the frame is a top bar of icon buttons with "Pages" in the center, which opens the views and pigeonholes with "Edit pigeonholes", and a bottom bar with "Find" and "Menu", which opens Feedback, Team, Billing, Replay setup, Rename workspace and Sign out. Each menu offers the same things at every width. No page has a frame of its own.
122. **Q-8** Every link, button and menu item goes somewhere real. No click leads to a missing page or does nothing. An app address that doesn't exist shows "That page isn't here" with "Back to the inbox", inside the app's frame, as in the answer prototype.
123. **Q-9** Everything Pigeon writes for a person (Ami's drafts and replies, emails, holding replies, Return flight notes) uses that person's own name and their own facts, never another person's or a fixed template's, and follows Q-5's copy rules. So do page titles in the browser tab. The demo workspace stays exactly as Q-6 describes: testing happens elsewhere, or ends with the reset.
124. **Q-10** Every email matches the emails prototype. Pigeon's own (the sign-in link, the invitation, the trial ending, a failed payment, a receipt) come from "Pigeon <hello@trypigeon.app>". Those sent to a workspace's customers (Ami's reply, a holding reply, a person's reply, a chat answered by email, a flock update, a Return flight note) come from "Ami at Bird Seed" or the person's name "at Bird Seed", at the workspace's support address, in the customer's own thread. Each reads well on a phone.
125. **Q-11** When something fails on Pigeon's side, the screen says "Something went wrong on our side" and "Refresh to try again. Nothing you did was lost." with "Refresh", inside the app's frame, as in the answer prototype.
