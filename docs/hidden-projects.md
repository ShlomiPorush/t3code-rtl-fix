# Hidden projects

Hide a project that you do not want to see in the sidebar and on Home, without
archiving it. Choose the projects in **Projects**, in the Extras section of T3
Code's Labs settings. A project with a check is shown. Every project is shown
by default. When two projects have the same name, the list shows their folders.

A hidden project stays in T3 Code as it is:

- Its threads keep running, and agents can still start threads in it.
- You can start a new thread in it from T3 Code's new thread command, which
  lists every project.
- A thread of the project that you open from a link or a notification opens
  as usual.

What is hidden:

- The project's folder in the boring sidebar, and its threads in every section
  of the sidebar: Pinned, Working, Done, Snoozed, and Settled.
- The project in the sidebar's project filter, and its threads in the sidebar's
  search.
- Its new thread drafts in the sidebar.
- The project's card on Home, its deployments, and its line in the list of
  projects without open work.

When you change the list, T3 Code's windows reload. Running sessions keep
running.

## Limits

- The list shows the projects of the T3 Code server on this computer. A
  project of a linked computer is not in it.
- The list needs T3 Code's own runtime, or Node.js 22.12 or newer on macOS.
  Without it, the row says that the projects could not be read.
- The workflow line on Home still counts the runs of a hidden project.
- Opening a thread of a hidden project while the sidebar is filtered to other
  projects sets the filter back to All projects.
- While a thread of a hidden project is open, the shortcuts for the next and
  previous thread do not move.
- When a T3 Code update changes its sidebar code so that the fix does not
  recognize it, hidden projects show in the sidebar again until the fix is
  updated, and the launcher writes one line to `launcher.log`. Home still
  hides them.
