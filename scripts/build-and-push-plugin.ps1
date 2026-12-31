param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('atlas-5e-pc-sheet', 'atlas-5e-encounter', 'atlas-5e-action-wheel')]
  [string]$Plugin,
  [switch]$NoPush,
  [switch]$DryRun
)

$argsList = @("scripts/build-and-push-plugin.mjs", $Plugin)
if ($NoPush) { $argsList += "--no-push" }
if ($DryRun) { $argsList += "--dry-run" }

& node @argsList
exit $LASTEXITCODE
