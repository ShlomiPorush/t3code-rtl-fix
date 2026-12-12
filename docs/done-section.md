# Done section in the boring sidebar

The Done section collects the threads that wait for your input, and the threads
that finished and that you have not opened since, from all the project folders
of the boring sidebar (Labs > Boring sidebar, group by project). Turn on **Done
section in the boring sidebar** in the Extras section of the Labs page. The
option is off by default. When you change it, T3 Code's windows reload, and
running sessions keep running.

- The section sits below Working and above Pinned. The threads that wait for
  input are first, then the thread that finished last. Click the header to
  collapse the section.
- A line separates the pinned threads from the Working and Done sections above
  them, so a pinned thread that shows Done is not read as a row of the section.
- A thread that T3 Code labels Input is in the section until you answer it,
  also after you open it.
- A finished thread is in the section when you have not opened it since. Its
  label is usually Done, or Woke after a snooze. A thread that needs approval,
  or that failed, stays in its folder.
- A finished thread that you open from the section stays there while it is open,
  but the count in the header leaves it out, because you have read it. When you
  open another thread, it returns to its folder. To put a thread back,
  use **Mark unread** in its menu.
- A thread that finishes while it is open does not enter the section.
- Pinned, snoozed, and settled threads stay where they are. A thread in one of
  T3 Code's thread groups stays in its group.

The option does not depend on the Working section. When a T3 Code update changes
the code that only the Done section needs, the other sidebar changes still apply, and
the launcher writes one line to `launcher.log`.
