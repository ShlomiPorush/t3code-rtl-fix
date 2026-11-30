# Preferred accounts

Mark the accounts of each provider that coding agents may prefer, for example
as the partner for a review. Choose the accounts in **Preferred accounts**, in
the Extras section of T3 Code's Labs settings. Agents read the choice from a
small file. They do not need T3 Code's interface or its data files.

## Choose accounts

1. Open T3 Code's settings, and then open **Labs**.
2. In the Extras section, open **Preferred accounts**.
3. Select each account to mark it as preferred. You can mark more than one
   account of a provider.
4. To remove the mark, select the account again.

The list shows the accounts that are set up in T3 Code, by provider. Each
account shows its usage limits and its banked resets, with the date and time
when the next banked reset expires. The button shows the preferred accounts,
or **None**.

A preferred account that T3 Code no longer lists shows as **Not found**. Select
it to remove it.

The usage list that opens from the usage chips in the sidebar marks each
preferred account with a star. It also shows the banked resets of each account
and when the next one expires.

## Read the choice

The fix saves the choice in `preferred-accounts.json`, in the folder where the
fix is installed:

| System | Default path |
|---|---|
| Windows | `%LOCALAPPDATA%\T3RTLFix\preferred-accounts.json` |
| macOS | `~/Library/Application Support/T3RTLFix/preferred-accounts.json` |

If you installed the fix with `-InstallDirectory`, the file is in that folder.
The file is on the computer where T3 Code runs, so an agent must run on the
same computer to read it.

The file has one key, `preferred`. It maps a provider to the list of the ids
of its preferred accounts:

```json
{ "preferred": { "codex": ["codex_codex_cyber", "codex_codex_support"], "claudeAgent": ["claude_ai2"] } }
```

- A provider key is T3 Code's driver kind, as `orchestrator_capabilities`
  reports it in `driverKind`, such as `codex` or `claudeAgent`.
- A value is an array of provider instance ids, as `orchestrator_capabilities`
  reports them in `providerInstanceId`. Each id matches
  `^[A-Za-z0-9_-]{1,64}$`. The order has no meaning.
- Ignore any other key.

An id in the list is a preferred account only when it is a string that matches
the pattern above and `orchestrator_capabilities` lists it with the same
`driverKind`. Ignore every other entry.

A provider has no preferred account when the file does not exist, the file is
not a JSON object, `preferred` is not an object, `preferred` has no array for
the provider, or no entry of that array is a preferred account. Then use your
own default.

The fix replaces the whole file in one step, so a reader never sees a partial
file. The fix writes only the `preferred` map, without empty or repeated
entries. Read only this file: the fix's `settings.json` and T3 Code's own files
are not part of this contract.

### Examples

These commands print the preferred Codex accounts, one on each line, or
nothing when there is none. They do not check `orchestrator_capabilities`.

PowerShell on Windows:

```powershell
$file = Join-Path $env:LOCALAPPDATA 'T3RTLFix\preferred-accounts.json'
$text = try { Get-Content -LiteralPath $file -Raw -ErrorAction Stop } catch { '' }
$data = if ("$text".TrimStart().StartsWith('{')) { try { ConvertFrom-Json -InputObject $text } catch { $null } }
$found = if ($data) { $data.PSObject.Properties | Where-Object Name -CEQ 'preferred' }
$map = $found.Value
$entry = if ($map -is [pscustomobject]) { $map.PSObject.Properties | Where-Object Name -CEQ 'codex' }
$ids = $entry.Value
if ($ids -is [array]) { $ids | Where-Object { $_ -is [string] -and $_ -cmatch '^[A-Za-z0-9_-]{1,64}\z' } }
```

Shell on macOS:

```sh
file="$HOME/Library/Application Support/T3RTLFix/preferred-accounts.json"
i=0
while id=$(plutil -extract "preferred.codex.$i" raw -o - "$file" 2>/dev/null); do
  case "$id" in ""|*[!A-Za-z0-9_-]*) ;; *) [ "${#id}" -le 64 ] && printf '%s\n' "$id" ;; esac
  i=$((i + 1))
done
```

## Limits

- The list offers only the accounts in T3 Code's provider list. In T3 Code's
  WSL-only mode, the list is empty.
- Banked resets show while T3 Code checked the account in the last 24 hours.
  When the next banked reset has expired, the banked resets are hidden until
  T3 Code checks the account again, because their count can be out of date.
- If the file cannot be read, for example after a manual edit that broke it,
  the fix does not overwrite it. **Preferred accounts** is turned off and says
  why. Fix or delete the file to choose again.
