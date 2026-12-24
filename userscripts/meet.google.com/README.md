# Google Meet Userscripts

Two userscripts for Google Meet calls: one turns off your microphone and camera when you join, the other offers to leave once the call empties out.

## Google Meet - Auto Mute on Join

Turns off the microphone and camera when you join a meeting.

### What it does

- clicks "Turn off microphone" and "Turn off camera" on the pre-join or in-meeting screen
- clicks each control once per meeting, then stops
- leaves a control alone once you switch it yourself
- gives up after 30 seconds
- starts again when you open another meeting in the same tab

## Google Meet - Auto Leave on Empty

Warns you when the call empties out and gives you a short countdown before leaving.

### What it does

- starts watching 15 seconds after the call UI appears, then reads the participant count every 5 seconds
- baseline is the highest people count Meet shows since monitoring started; when only the rendered video tiles can be counted, it never prompts, since pinning, spotlight or a presentation shows fewer tiles
- prompts when you are alone and the baseline was more than 1
- prompts when the baseline is 6 or more and at least 2 people drop, making up 50% or more of the previous count
- only prompts after two low readings in a row; a count it cannot read never prompts
- shows a 3 second overlay with "Stay in meeting" and plays a short tone
- clicks "Leave call" when the countdown ends; cancelling resets the baseline

### Limitations

- the participant count comes from page text and a hard-coded element id, so Meet markup changes can break it; when nothing can be read, it stays quiet instead of leaving
- the people-count fallback looks for the English label "People", so in other UI languages it may only see video tiles and never prompt
