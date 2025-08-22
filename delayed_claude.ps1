# PowerShell script to delay execute claude command with sleep prevention
Write-Host "Preventing system sleep and screen timeout..."

# Prevent system sleep during execution
Add-Type -TypeDefinition @"
    using System;
    using System.Runtime.InteropServices;
    public class PowerState {
        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern uint SetThreadExecutionState(uint esFlags);
        public const uint ES_CONTINUOUS = 0x80000000;
        public const uint ES_SYSTEM_REQUIRED = 0x00000001;
        public const uint ES_DISPLAY_REQUIRED = 0x00000002;
    }
"@

# Keep system awake
[PowerState]::SetThreadExecutionState([PowerState]::ES_CONTINUOUS -bor [PowerState]::ES_SYSTEM_REQUIRED -bor [PowerState]::ES_DISPLAY_REQUIRED)

Write-Host "Waiting 3600 seconds before executing command..."
Start-Sleep -Seconds 3600

Write-Host "Executing claude command..."
& claude --dangerously-skip-permissions "hello, im doing a genealogy app, i make some plan @PLAN.md, \n i want you conver it to Todo List in you CONTEXT, SYNC Status first, and checkout one by one \n done all tasks, if you perplexed at some step, you can decide yourself"

Write-Host "Command completed, restoring normal power settings..."
# Restore normal power behavior
[PowerState]::SetThreadExecutionState([PowerState]::ES_CONTINUOUS)

Write-Host "Press any key to continue..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")