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
| NixOS | One sheet on each laptop, because they don't share it. |
| Kubernetes | One sheet across both. At first, all pods stand on it as a town. |
| Where things are kept, who keeps watch, who runs the place, what people visit, only here for you, the way in | One sheet each, in the order in which a request falls through them, from the last to the first. |
| Cloudflare | A cloud, because it's the only part that isn't at home. It has a tile for each thing that it does. |

Next to that stands the owner's PC, with a cable to each thing that it decides about: NixOS on the laptops, Git for Kubernetes,
Terraform for Cloudflare and Tailscale. It's the brain, but not the heart: when it's off, all of this goes on. Keyhole knows
nothing about it, so the page says that this part isn't live. Tailscale is the dark plate below, on which the laptops, the PC and
the phone stand, because it connects them. A dark cable goes from it up into the cluster, to its ten pods: one that looks after
them, and one door for each of nine dashboards. Dark is only what's in the private network.

"Only here for you" has keyhole's three programs, and a glass box with the three programs that visitors may break. The page itself
was there, too, until the owner decided on the same day that Cloudflare should hand it out. Now it's one of the tiles on the cloud.

## Look

White paper, black ink, sheets of colored acrylic, and Host Grotesk. Lines have three widths. Every color belongs to one layer,
in the drawing, on buttons and in the list of chapters. Yellow is whatever is there for visitors. Red is only for trouble. Dots
that move are questions when they're white, wishes when they're yellow, and changes when they're black. There's one light look,
because it's paper.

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
5. Cloudflare, with the time that the visitor's own request takes, and Tailscale.
6. The PC, and how a change gets from it into the cluster. Whoever likes can send one on its way and follow it.
7. Keyhole: how this page knows all of this, and why strangers may touch it.
8. Pull one out: the five experiments. The guards: six switches and three gates.
9. What went wrong so far, with the parts that it was about. All of it again, to look around, and to put it back together.

Without JavaScript there's a picture of the drawing and all of the texts, and nothing that couldn't work. With reduced motion,
nothing flies, no dots travel, and nothing turns by itself. Nothing on the page moves because of somebody else, or while numbers
come in. While the homelab can't be reached, places are empty outlines, and the buttons play recordings that are called that.

## Left out on purpose

- The knobs, meters, lamps and the recorder of the control room, and its dark look.
- Anything live about the PC, Cloudflare or Tailscale. Keyhole would need keys for that.
- The names of the owner's devices and of the private network.
