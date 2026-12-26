# Taken apart

The owner looked at five designs on 26 December 2026 and chose this one: "I like the taken apart approach best, just polish it
more. Also include cloudflare and tailscale in the diagram since they are used by the cluster. Include the workstation PC as the
kind of brain controlling the cluster. Make sure to include the keyhole to make the website interactive with the actual
cluster." It replaces the control room of the day before, of which keyhole and all that listens to it stay as they are.

## The idea

The homelab is a thing that lies on a table, and the page takes it apart. A drawing stays on the screen, and the text beside it
says what to look at. While somebody scrolls, layers fly off, laptops open and the camera moves. Everything in the drawing is
what's running right now: a block is a pod, its height is the memory it takes, and it's round on one laptop and square on the
other one. Whoever pulls out a block pulls it out of the real cluster.

## What's in the drawing

| From below to above | What it is |
|---|---|
| Two laptops | They open. How busy or full each piece is, is drawn into it. |
| NixOS | Its snowflake on each laptop, because they don't share it. |
| Kubernetes | A container ship across both, because the word is Greek for helmsman. At first, all pods stand on it as its cargo. |
| Where things are kept | A drawer with a front and compartments |
| Who keeps watch | An eye. It looks at the pointer, or at whatever somebody has chosen. |
| Who runs the place | Three gears that fit into each other |
| What people visit | A browser window, with the address of whatever is chosen in it |
| Only here for you | A ticket |
| The way in | A doormat |
| Cloudflare | A cloud, because it's the only part that isn't at home. It has a tile for each thing that it does. |

Next to that stands the owner's PC, with a cable to each thing that it decides about: NixOS on the laptops, Git for Kubernetes,
Terraform for Cloudflare and Tailscale. It's the brain, but not the heart: when it's off, all of this goes on. Keyhole knows
nothing about it, so the page says that this part isn't live. Tailscale is the dark plate below, on which the laptops, the PC and
the phone stand, because it connects them. A dark cable goes from it up into the cluster, to its ten pods: one that looks after
them, and one door for each of nine dashboards. Dark is only what's in the private network.

"Only here for you" has keyhole's three programs, and a glass box with the three programs that visitors may break. The page itself
was there, too, until the owner decided on the same day that Cloudflare should hand it out. Now it's one of the tiles on the cloud.

In the evening the owner looked at it again: "they seem very bland? each layer seems the same as the last except it has different
colors", while Cloudflare "looks like the cloudflare logo, and hence it has meaning". So each layer is cut into something that
says what it's for, and the main block of each app becomes its logo when its layer comes apart. The plate under a logo is still
round or square, and a logo is still as high as the memory that its pod takes. The small pieces next to the headings have the
same shapes.

## A request

"It just goes from cloudflare to one layer below it, bounces between some 2-3 objects and comes back. it doesnt say much as it
is", the owner said about the dots that ran through the drawing before. Now one question at a time goes through it, with a tag at
each stop that says who has it and what happens to it there. It has a chapter of its own between Cloudflare and Tailscale, with
three real requests: one for the three in the glass box, one for the owner's projects, and one that wakes up an app. The drawing
only shows the layers that it passes, the text lights up line by line, and the page says how long it really took, since the
drawing is some hundred times slower. While an app starts, the dot waits at the one that wakes it. If nobody answers, it ends in a
red cross where it got lost.

The page may only read the answer of the first one, so that's the only one whose way is measured. Of the others it knows when
they've answered. The stops are written down in `content/ways.yaml`, and the build stops if one of them isn't allowed by the
cluster's network rules.

## The logs

"id like the logs to be optionally more detailed here like they are on dedup", the owner said, and "i need the logs to be ACTUALLY
real homelab logs". So there's a chapter with the newest lines out of Loki. In the list, a line is a sentence that everybody
understands, with the logo of whoever wrote it. A tap opens the original, word for word, with every value in it marked and
explained, and why the program does that. One can leaf through them like through a book. The same card opens behind each step of
an experiment, behind the answer of the guards, and next to them, for the last times that something was refused.

Loki has a lot in it that isn't for strangers: addresses, names, and projects that aren't shown. So nothing gets out because
nobody thought of it. Keyhole's repo has a list of 28 kinds of lines, each with a pattern for the whole line, and a type for each
value. A line that doesn't fit doesn't exist for visitors, and a part of it that isn't on the list is blacked out, so that one can
see that something is missing. Lookout can't ask Loki anything else either, because there's a small window between them that only
knows six questions. What happens in the glass box is told by glove, since Loki is a few seconds late.

A line that comes all the time only has one row per hour, with how often it came. The list never moves by itself: a button says
how many new ones there are. In the drawing, a line is a slip of paper that goes from its writer to Alloy, Loki, lookout, keyhole
and the visitor. While the homelab is off, there are lines that were recorded, and they say from when they are.

## Look

White paper, black ink, sheets of colored acrylic, and Host Grotesk. Lines have three widths. Every color belongs to one layer,
in the drawing, on buttons and in the list of chapters. Yellow is whatever is there for visitors. Red is only for trouble. Dots
that move are questions when they're white, wishes when they're yellow, and changes when they're black. A slip of paper is a line
from the logs. There's one light look, because it's paper.

It's drawn on a canvas with an orthographic view of our own, about 40 KB with everything. A library for 3D would be ten times
that, and couldn't draw ink lines without tricks.

## The page

On a phone the drawing takes the upper half and stays there. On a wide screen, and on a phone that's held sideways, it takes the
right side. The chapters:

1. All of it, and two buttons: take it apart, or break something at once.
2. The two laptops, closed, and then each one opened, with its last 24 hours.
3. NixOS, and Kubernetes with its town.
4. The layers, one at a time. A tap on a block or on a name opens a card about it, and shows who may talk to it, and to whom it
   may talk. The card lies on the text and never on the drawing. Apps that sleep can be woken up.
5. Cloudflare, how a request gets in, and Tailscale.
6. The PC, and how a change gets from it into the cluster. Whoever likes can send one on its way and follow it.
7. Keyhole: how this page knows all of this, and why strangers may touch it.
8. Pull one out: the five experiments. The guards: six switches and three gates.
9. What they all write down: real lines from the logs.
10. What went wrong so far, with the parts that it was about. All of it again, to look around, and to put it back together.

Without JavaScript there's a picture of the drawing and all of the texts, and nothing that couldn't work. With reduced motion,
nothing flies, no dots travel, and nothing turns by itself. Nothing on the page moves because of somebody else, or while numbers
come in. While the homelab can't be reached, places are empty outlines, and the buttons play recordings that are called that.

## Left out on purpose

- The knobs, meters, lamps and the recorder of the control room, and its dark look.
- Anything live about the PC, Cloudflare or Tailscale. Keyhole would need keys for that.
- The names of the owner's devices and of the private network.
