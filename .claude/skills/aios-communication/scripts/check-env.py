#!/usr/bin/env python3
"""
AIOS Environment Check Script

Checks if the AIOS environment is properly configured and ready for use.
Run this before attempting to communicate with AIOS.
"""

import os
import sys
import subprocess
from pathlib import Path
from typing import List, Tuple


class Colors:
    """ANSI color codes for terminal output"""
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RESET = '\033[0m'
    BOLD = '\033[1m'


def print_status(check_name: str, passed: bool, message: str = ""):
    """Print a status check result"""
    status = f"{Colors.GREEN}✓{Colors.RESET}" if passed else f"{Colors.RED}✗{Colors.RESET}"
    print(f"  {status} {check_name}", end="")
    if message:
        print(f" - {message}")
    else:
        print()


def check_env_file() -> Tuple[bool, List[str]]:
    """Check if .env.local exists and has required variables"""
    env_path = Path(".env.local")
    issues = []

    if not env_path.exists():
        issues.append(".env.local file not found")
        return False, issues

    content = env_path.read_text()

    # Check for API keys (at least one required)
    api_keys = [
        "SILICONFLOW_API_KEY",
        "OPENAI_API_KEY",
        "NVIDIA_API_KEY"
    ]
    has_api_key = any(key in content for key in api_keys)

    if not has_api_key:
        issues.append("No API key found (need SILICONFLOW_API_KEY, OPENAI_API_KEY, or NVIDIA_API_KEY)")

    # Check for AIOS_BASE_URL (optional but recommended)
    if "AIOS_BASE_URL" not in content:
        issues.append("AIOS_BASE_URL not set (optional, defaults to SiliconFlow)")

    return len(issues) == 0 or has_api_key, issues


def check_bus_directory() -> Tuple[bool, List[str]]:
    """Check aios_bus directory structure"""
    bus_root = Path("aios_bus")
    issues = []

    if not bus_root.exists():
        issues.append("aios_bus directory not found")
        return False, issues

    required_dirs = ["inbox", "processing", "outbox", "sessions", "logs"]
    for dir_name in required_dirs:
        dir_path = bus_root / dir_name
        if not dir_path.exists():
            issues.append(f"Missing subdirectory: {dir_name}")

    return len(issues) == 0, issues


def check_daemon_status() -> Tuple[bool, List[str]]:
    """Check if AIOS daemon is running"""
    issues = []

    # Check for daemon process - platform specific
    try:
        if sys.platform == 'win32':
            # Windows: check for node.exe processes
            result = subprocess.run(
                ["tasklist", "/FI", "IMAGENAME eq node.exe", "/FO", "CSV"],
                capture_output=True,
                text=True,
                shell=True
            )
            # Check if any node process is running (daemon would be one of them)
            if "node.exe" not in result.stdout:
                issues.append("AIOS daemon not running (no node.exe found)")
                return False, issues
        else:
            # Unix-like: use pgrep
            result = subprocess.run(
                ["pgrep", "-f", "aios-enhanced-daemon"],
                capture_output=True,
                text=True
            )

            if result.returncode != 0:
                issues.append("AIOS daemon not running")
                return False, issues

    except Exception as e:
        issues.append(f"Could not check daemon status: {e}")
        return False, issues

    return True, issues


def check_sdk_import() -> Tuple[bool, List[str]]:
    """Check if SDK can be imported"""
    issues = []

    # First check if tsx is available (use shell=True on Windows)
    try:
        result = subprocess.run(
            ["npx", "tsx", "--version"],
            capture_output=True,
            text=True,
            timeout=10,
            shell=(sys.platform == 'win32')
        )
        if result.returncode != 0:
            issues.append("tsx not available - run 'npm install'")
            return False, issues
    except FileNotFoundError:
        issues.append("npx not found - Node.js may not be installed")
        return False, issues
    except Exception as e:
        issues.append(f"Could not check tsx: {e}")
        return False, issues

    # Check SDK source file exists
    sdk_path = Path("src/aios/agent-bridge/sdk/index.ts")
    if not sdk_path.exists():
        issues.append("SDK source not found at src/aios/agent-bridge/sdk/index.ts")
        return False, issues

    return True, issues


def check_node_modules() -> Tuple[bool, List[str]]:
    """Check if node_modules exists and has required packages"""
    issues = []

    node_modules = Path("node_modules")
    if not node_modules.exists():
        issues.append("node_modules not found - run 'npm install'")
        return False, issues

    required_packages = ["uuid", "@types/node"]
    for pkg in required_packages:
        pkg_path = node_modules / pkg
        if not pkg_path.exists():
            issues.append(f"Missing package: {pkg}")

    return len(issues) == 0, issues


def main():
    """Main entry point"""
    print(f"{Colors.BOLD}{Colors.BLUE}AIOS Environment Check{Colors.RESET}\n")

    checks = [
        ("Environment File (.env.local)", check_env_file),
        ("Node Modules", check_node_modules),
        ("AIOS Bus Directory", check_bus_directory),
        ("Daemon Status", check_daemon_status),
        ("SDK Import", check_sdk_import),
    ]

    all_passed = True
    results = []

    for check_name, check_func in checks:
        passed, issues = check_func()
        results.append((check_name, passed, issues))
        if not passed:
            all_passed = False

    # Print results
    for check_name, passed, issues in results:
        print_status(check_name, passed)
        for issue in issues:
            color = Colors.YELLOW if passed else Colors.RED
            print(f"      {color}• {issue}{Colors.RESET}")

    print()

    # Summary
    if all_passed:
        print(f"{Colors.GREEN}{Colors.BOLD}✓ All checks passed! AIOS is ready to use.{Colors.RESET}")
        print()
        print("Quick start:")
        print("  npx tsx .claude/skills/aios-communication/scripts/quick-send.ts \"Hello AIOS\"")
        return 0
    else:
        print(f"{Colors.YELLOW}{Colors.BOLD}! Some checks failed. See issues above.{Colors.RESET}")
        print()
        print("To fix:")
        print("  1. Ensure .env.local has an API key (SILICONFLOW_API_KEY, OPENAI_API_KEY, or NVIDIA_API_KEY)")
        print("  2. Run 'npm install' to install dependencies")
        print("  3. Start the daemon: npx tsx scripts/aios-enhanced-daemon.ts")
        print("  4. Run this check again")
        return 1


if __name__ == "__main__":
    sys.exit(main())
