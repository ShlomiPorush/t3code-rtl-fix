# Home page

The Home page shows what is in the middle in every project, in place of the new
thread that T3 Code opens with. Turn on **Home page** in the Extras section of
T3 Code's Labs settings. The option is off by default. When you change it, T3
Code's windows reload, and running sessions keep running.

Home opens when T3 Code starts, when you click the T3 Code logo, and wherever
T3 Code goes back to its start page, such as after you delete the open thread.

## In the middle

Each project with open work has a card. Open work is:

- Threads that you did not settle in T3 Code. A snoozed thread is hidden until
  T3 Code itself brings it back.
- Open pull requests that are not dependency updates by Dependabot or Renovate.

Projects that are pinned in T3 Code come first and always have a card. Next are
projects with a working agent, and then the projects you used last. Projects of
the same repository, such as one on each computer, are one card.

Cards and their rows keep their places while Home is open. A new card goes to the
end, and a new thread to the top of its card. The order is made again when you
open Home.

| Mark | What it says |
|---|---|
| Dot that pulses | An agent works, in a connected computer. |
| Amber dot | The thread waits for your answer or approval. |
| Green dot | The agent finished, and you did not open the thread since. |
| Red dot | The last run stopped on an error. |
| Ring | An open thread that nobody works on. |

The head of a card names the most urgent state of its threads: waiting, then
working, finished, and error. The card takes the color of that state. A waiting
or working card is lit, and a finished or failed card has a colored edge. Rest
the pointer on a dot to see the state of its thread.

Right-click a thread, or press Shift+F10 on it, to open T3 Code's own thread
menu, as in the sidebar, with settle, snooze, pin, mark unread, copy, archive,
and delete. Rename the thread, filter by its project, or share it with a guest
in the sidebar or in the thread itself.

Right-click a project's name, or press Shift+F10 on it, to open the project's
menu, as in the sidebar: new thread, copy path, pin or unpin the project, and
project settings. This works on its card, in the list of projects without open
work, and on its own page.

A pull request is on the row of the thread it is linked to, or has a row of its
own. "Ready to merge" means that GitHub can merge it now. In a repository
without checks, the row says "no checks". Threads that had no activity for two
weeks come last, in a weaker color. A card shows five rows, and its button shows
the others.

The tag at the end of a project's line of counts is its latest release on
GitHub, or its newest tag when it has no releases. When the default branch has
commits that are not in it, the tag says how many, such as `v1.4.0 +3`. Click
the tag to see the release, or the commits since it.

Click a project's name to open its own page, which also lists its dependency
updates.

## Workflow runs

When T3 Code's Workflows are on, in its Labs settings, a line above the cards
says how many workflow runs need you, how many run, and how many finished. A
run needs you when it waits for an answer to its question, or when it is
paused. A run and the runs that it started count as one. A run that ended counts
as finished until you open each thread of its agents whose answer came after
you last opened it. Click the line to open T3 Code's Workflows page. The line is
hidden when there is none of these.

The line covers the T3 Code server on this computer only. It is read from T3
Code's database every 15 seconds, so a change can take that long to show.

## Counts

| Count | What it counts |
|---|---|
| Issues | Open issues. |
| Pull requests | Open pull requests, dependency updates among them. |
| Security alerts | Open alerts of Dependabot, code scanning, and secret scanning together, by severity. |

The counts and the version always fit on one line. The security count shows one
number for each severity that has alerts, in its color: critical in red, high in
orange, medium in amber, and low in gray, followed in gray by alerts without a
severity, such as found secrets. It covers only the sources that are on in the
repository and that your account may read. A
count that GitHub does not give is left out, so 0 always means that GitHub
answered 0.

Rest the pointer on a count, or move to it with Tab, to see its list, as in the
thread details card: the issues and pull requests updated last, and the
security alerts of each source, the most severe first. Move the pointer into the
list, or press the Down arrow, to reach its items. Security alerts open on
GitHub. Escape closes the list.

## Deployments

Beside the cards, a **Deployments** column shows the GitHub deployment
environments of every project on Home, such as Production and Preview. It
shows the same environments as the
[repository status section](deployments.md): environments deployed in the last
30 days, without destroyed ones. In a narrow window the column moves below the
cards, and it is hidden when no project has such an environment.

Each project has a box, with one row for each environment: its state, such as
Failed, In progress, Waiting, or Active, and how long ago it was last deployed.
Environments whose last deployment failed come first, then those that run or
wait for an approval, then the others, the newest first. The projects follow
the same order, by their most urgent environment. A box shows four
environments, and its button shows the others.

- Rest the pointer on a row to see the last 10 deployments of that environment.
- Click a row to open the deployment history of that environment on GitHub.
- Click a deployment in that list to open its site, when it reports one.
- Click a project's name to open its page.

## Side panel

A pull request or an issue that you click on Home opens in T3 Code's own side
panel, beside the cards, as it does in a thread. That covers the pull request
rows, the pull request numbers under threads, and the items in the lists of the
counts. Hold Ctrl, or click with the middle button, to open GitHub instead.

The panel shares its tabs with T3 Code's Issues page, so a tab opened on Home
also shows there, and the other way around. It shows only for a project whose
T3 Code server can show issues.

The panel is T3 Code's own, and Home finds it in T3 Code's code when it opens.
When a T3 Code update changes it so that Home cannot find it, a click opens T3
Code's Pull requests or Issues page instead, as before. A click in the first
moment after Home opens does the same. When the panel fails to show, it closes,
and the next click opens those pages.

Projects without open work are listed below the cards. Projects whose pull
requests GitHub did not give, or gave in part, have a list of their own.
"Read in part" means that GitHub did not give everything about the project, or
that it has more than the 30 pull requests that were read last.

Home itself does not change anything on GitHub. The side panel has T3 Code's
own actions, such as merging a pull request, and the cards show their result
when Home reads the repository again.

## Where the data comes from

Projects and threads are T3 Code's own live data. GitHub is read with the `gh`
command, which must be installed and signed in. Answers are kept in
`home-cache.json` in the folder of the fix, so Home shows them at once, also
after a restart of T3 Code. The file holds the titles and authors of issues
and pull requests, the packages and rules that alerts are about, the
deployments of each environment, and counts, and no sign-in. The addresses of
deployed sites are left out of the file, because they can hold an access token,
so after a restart a deployment opens its site again only after the next read.
Answers older than a week are dropped. A repository is read again:

- When you open Home or come back to its window, and the answer is older than 15
  minutes.
- Once an hour while T3 Code is open, after Home was opened.

When **Repository status** is on, the section in the thread details card reads
the issues, pull requests, alerts, and deployments of the thread's repository,
and Home takes them over without a request of its own. Deployments that the card
read in the last 15 minutes are not read again by Home. Whether a pull request
can be merged is only in Home's own reads.

A read of a repository uses one point of GitHub's hourly GraphQL limit, a read
of its deployments one to six more, by how many deployments it had in the last
30 days, and a read of its alerts at least three requests of the hourly REST
limit. Both limits are 5,000. Secrets that secret scanning found are hidden by GitHub and are not
read.

## When T3 Code changes

When a T3 Code update changes the code of the start page, T3 Code shows its own
start page, and the launcher writes one line to `launcher.log`. T3 Code's own
start page also shows when Home fails, and when there are no projects.

When a T3 Code update changes how it keeps workflow runs, the workflow line is
hidden, and the launcher writes one line to `launcher.log`.

When a T3 Code update changes its thread menu or the parts of its project menu
so that Home cannot find them, a right click on a thread or a project's name on
Home opens no menu.
