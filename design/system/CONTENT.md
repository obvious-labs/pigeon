How Pigeon writes: measured from the prototypes by the extraction build, then this product's own rules. The measurements live in `CONTENT.draft.md` (kept for the record); the rules below were agreed with the build owner (rev 11, woc_er7). Where this file and the default writing guide disagree, this file wins.

## Measured from the prototypes

| What | Found | Rule |
| --- | --- | --- |
| Sentences | 588 sentences on 277 screens; 9.3 words on average; 15 over 20 words | Keep: short sentences. |
| Contractions | 284 | Keep: contractions read as human. |
| Exclamation marks | 43 in marketing pages, 0 in the app | Keep: none in the app. |
| "Please" and "sorry" | 86 and 21 | Use only when the product truly failed someone. |
| Em dashes | 0 | Keep: none. |
| Serial comma | 103 with, 86 without | Rule: use the serial comma. |
| Title Case labels | Back to Inbox; Cancel Flock; Keep Gmail; Disconnect Gmail; Connect Stripe | Proper nouns and product names only; sentence case otherwise. |
| Button verbs | Menu (212), Pages (198), Find (198), Manage (198), Send (121), Done (112), Back (78) | Rule: buttons start with a verb. |
| Dates | November 3; December 1; December 18 | Rule: "November 3" style. |
| Times | 10:36 AM; 10:31 AM | Rule: "10:36 AM" style. |
| Money | $58.00; $200; $29 | Rule: "$58.00" style. |

Button and action labels: Menu · Pages · Find conversations, messages, pages · Manage · Send · Done · Back · Approve and send · Edit draft · Take it from here · Try again · Write the reply · Move

## Error messages: the pattern (woc_er7)

Every failure in the app says three things, in this order:

1. **What happened**: past tense, naming the thing that failed, never the code, digest or stack. No blame: "The reply was not sent", not "You entered a bad address" (that one is a field error, not a failure).
2. **What it cost, honestly**: one clause that says what was lost or kept, or nothing when nothing was lost. "Nothing was changed", "Your draft is still here", "3 of 5 went out". Never guess at a cost: if Pigeon does not know, the words say what is known and stop.
3. **The one thing to do**: a single next action, carried by a button or a link when the screen can offer it. "Try again." is the action for a failure that might succeed on a second attempt; "Try again in a moment." when the cause usually clears itself; "Connect Gmail again." when the fix is known and specific. Never two asks, never "Reload or contact support."

Tone: the kind voice the prototypes draw, a capable colleague, no alarm, no apology unless Pigeon truly failed someone, no exclamation marks.

### The words in use

| Failure | Title | Words |
| --- | --- | --- |
| A reply send is refused (W-31) | The reply was not sent | The reason Gmail gave, when it gave one. Your draft is still here. Try again. |
| The sign-in ends while a reply is half-written (woc_er6) | Your sign-in ended | Your sign-in ended, so the reply did not send. Your draft is still here. → Sign in again |
| Ami's model is down (W-44) | Ami isn't responding right now | Ami's model is not answering. Nothing was lost. Try again in a moment. |
| Ami skips a message (woc_er6) | (the activity log's line) | Skipped "subject" — the why rides in the line's detail, written to the same pattern by the writer. |
| A screen fails to render | Something went wrong | The screen did not load. Nothing was changed. Try again. |
| A setup step fails | (the step's own title) | What failed. What you keep. The one step to take. |
| The chat's send fails | (no title, a bubble) | Your message did not go through. It is still in this chat. Try again in a moment. |
| A connection was revoked (W-59) | (the card's state) | Access was revoked in Gmail. Nothing has been read since 8:41 AM. Connect Gmail again on this card. |
| A connector's callback did not complete | (the card's state) | Slack could not be connected just now. Nothing was connected. Try again from its card. |
| A connect started in another workspace | (the step's error slot) | That connection was started in a different workspace. Nothing was connected. Start the connection from this workspace. |
| The setup read fails (step 2) | (the step's own title) | The read did not run. Nothing was stored. Reload this step to try again. |
| The setup read stops early (step 2 timeout) | (the step's own title) | The read stopped early: 7 of 50 messages were sorted. The tallies below are the ones Ami finished. Reload this step to try again. |
| The setup read fails (step 1 preview) | (no title) | Your recent messages could not be read just now. Nothing was stored, and you can still continue. |
| The sorting try fails (settings preview) | (no title) | Ami could not sort that just now. Nothing was changed. Try again in a moment. |
| A team email fails to send, a team invitation fails (in flight — the fixing packages apply these words) | (the surface's own title) | The email did not send. Nothing reached the teammate. Try again. — The invitation did not go out. Nothing was sent to the address. Try again. |

### The rules a failure message must pass

- Says what happened in the past tense, without the error's stack, digest or raw message unless the provider's own words carry the cause (W-39: a refused send quotes Gmail's reason).
- Says what was lost, or says nothing about loss when nothing was lost. "Nothing was changed." is the honest clause for a refused action.
- Offers exactly one action, as words the button itself can carry. If the message and the button would both say "Try again", the sentence gives the reason to expect a different outcome ("Try again in a moment.") and the button stays "Try again".
- Never says "something went wrong" alone, never offers two ways out, never blames the person.
