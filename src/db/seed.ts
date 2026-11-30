import 'dotenv/config';
import { count, eq } from 'drizzle-orm';
import { client, db } from './index';
import { posts, users } from './schema';
import { hashPassword } from '../lib/password';

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

const SAMPLE_POSTS = [
  {
    title: 'A Practical Checklist for Troubleshooting Network Connectivity Issues',
    slug: 'practical-checklist-troubleshooting-network-connectivity',
    excerpt:
      'A step-by-step IT Support field methodology for isolating local adapter, gateway, DHCP, and DNS problems quickly without guesswork.',
    tags: JSON.stringify(['it-support', 'networking', 'troubleshooting', 'windows']),
    status: 'published' as const,
    offsetDays: 6,
    content: `When a user reports *"the internet is down,"* jumping straight to router reboots wastes time and hides the root cause. A structured bottom-up checklist lets an IT Support technician pinpoint the failing layer in under five minutes.

## 1. Verify the Physical and Link Layer First

Before running commands, check the obvious hardware indicators:

- Confirm the Ethernet cable is seated firmly and link/activity LEDs are lit.
- For Wi-Fi endpoints, verify Airplane Mode is off and the workstation is connected to the expected corporate SSID rather than a guest network.
- Test whether multiple users in the same area are impacted to distinguish a single endpoint issue from a switch or ISP outage.

## 2. Inspect IP Configuration and DHCP Lease

Open PowerShell or Command Prompt to confirm the machine holds a valid IPv4 address, subnet mask, default gateway, and DNS servers. An address starting with \`169.254.x.x\` indicates APIPA (DHCP failure).

\`\`\`powershell
# Inspect current IPv4 interface settings and DHCP lease status
ipconfig /all

# Release and renew a stale DHCP lease if needed
ipconfig /release
ipconfig /renew
\`\`\`

## 3. Isolate Local Stack, Gateway, and External Routing

Test connectivity in sequence so each reply narrows the fault domain:

1. **Loopback** (\`127.0.0.1\`) verifies the OS TCP/IP stack.
2. **Default Gateway** verifies local LAN or Wi-Fi reachability.
3. **External IP** (e.g., \`1.1.1.1\`) verifies outbound routing independent of DNS.

\`\`\`powershell
# Check gateway reachability and trace external path
Test-NetConnection -ComputerName 1.1.1.1 -TraceRoute

# Confirm TCP port 443 is reachable (useful behind corporate firewalls)
Test-NetConnection -ComputerName cloudflare.com -Port 443
\`\`\`

## 4. Diagnose DNS Resolution Separately

If an external IP responds to ping but websites fail to load in the browser, you are dealing with DNS rather than routing.

\`\`\`powershell
# Flush local DNS resolver cache
ipconfig /flushdns

# Query a domain against the configured resolver and a public fallback
Resolve-DnsName example.com
Resolve-DnsName example.com -Server 1.1.1.1
\`\`\`

### Documenting the Root Cause in the Ticket

Always record the failing layer (cable, DHCP, gateway, DNS, or upstream ISP) along with the exact fix in your helpdesk ticket. Consistent notes turn recurring incidents into permanent infrastructure fixes.`,
  },
  {
    title: 'Essential PowerShell Commands Every IT Support Technician Should Know',
    slug: 'essential-powershell-commands-it-support-technicians',
    excerpt:
      'Speed up daily Windows endpoint diagnostics, service recovery, disk health checks, and Event Viewer triage with reliable PowerShell one-liners.',
    tags: JSON.stringify(['it-support', 'powershell', 'windows', 'diagnostics']),
    status: 'published' as const,
    offsetDays: 3,
    content: `Clicking through Control Panel and Device Manager works for occasional fixes, but PowerShell makes everyday Windows IT Support faster, repeatable, and easier to audit.

## 1. Quick Workstation Inventory and Uptime

Start remote troubleshooting sessions by confirming hardware specs, OS build, and how long the machine has been running since its last reboot.

\`\`\`powershell
# Gather OS version, hostname, memory, and last boot timestamp
Get-CimInstance Win32_OperatingSystem |
  Select-Object CSName, Caption, Version, LastBootUpTime

# Check free space across all local fixed drives
Get-Volume | Where-Object DriveLetter |
  Select-Object DriveLetter, FileSystemLabel,
    @{Name='FreeGB';Expression={[math]::Round($_.SizeRemaining / 1GB, 2)}},
    @{Name='TotalGB';Expression={[math]::Round($_.Size / 1GB, 2)}}
\`\`\`

## 2. Managing Stuck Windows Services Safely

Print spooler freezes and stalled update agents are classic helpdesk tickets. Checking and restarting a service cleanly takes seconds:

\`\`\`powershell
# Inspect Print Spooler status and restart cleanly
Get-Service -Name Spooler
Restart-Service -Name Spooler -Force
\`\`\`

## 3. Filtering Event Viewer Without the Lag

Opening the graphical Event Viewer on a slow workstation can take minutes. Query recent critical and error events directly from the terminal instead:

\`\`\`powershell
# Show the 15 most recent System log errors and critical events
Get-WinEvent -FilterHashtable @{
  LogName = 'System'
  Level   = 1, 2
} -MaxEvents 15 | Format-Table TimeCreated, Id, ProviderName, Message -AutoSize
\`\`\`

### Checking Application Crashes

Swap \`LogName = 'System'\` with \`LogName = 'Application'\` to capture faulting module names and error codes right before escalating a software bug to Tier 2 or the vendor.

## 4. Checking Active Listening Ports and Processes

When a local service fails to bind to a port or behaves unexpectedly, inspect listening sockets along with their owning process ID:

\`\`\`powershell
Get-NetTCPConnection -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess |
  Sort-Object LocalPort |
  Format-Table -AutoSize
\`\`\`

Building a personal snippet library of verified read-only diagnostic commands drastically cuts average resolution time while minimizing the risk of accidental configuration drift.`,
  },
  {
    title: 'Hardening Endpoint Security in Small Offices: A Helpdesk Field Guide',
    slug: 'hardening-endpoint-security-small-offices-helpdesk-guide',
    excerpt:
      'High-impact security habits every IT Support team can deploy today—from least-privilege accounts and disk encryption to phishing-resistant ticket verification.',
    tags: JSON.stringify(['it-support', 'security', 'helpdesk', 'endpoints']),
    status: 'published' as const,
    offsetDays: 1,
    content: `Security in small and mid-sized offices rarely fails because of exotic zero-day exploits. Most incidents start with everyday gaps: shared local administrator accounts, unpatched browsers, or unverified password reset requests.

## 1. Enforce Least Privilege on Every Workstation

Users should never run day-to-day email and web browsing under a local administrator account. Separating standard user accounts from dedicated admin credentials immediately limits the blast radius of malicious attachments.

- Provision standard user accounts for routine work.
- Require unique administrative credentials for software installation and system changes.
- Audit local Administrators group membership quarterly.

\`\`\`powershell
# Audit members of the local Administrators group on a Windows endpoint
Get-LocalGroupMember -Group "Administrators"
\`\`\`

## 2. Enable Full-Disk Encryption and Back Up Recovery Keys

Laptops leave the office constantly. Without full-disk encryption (BitLocker on Windows or FileVault on macOS), a stolen device turns directly into a data breach.

\`\`\`powershell
# Verify BitLocker protection status across local volumes
Get-BitLockerVolume | Select-Object MountPoint, ProtectionStatus, EncryptionPercentage
\`\`\`

Always store recovery keys in a centralized, access-controlled vault rather than plain spreadsheets or local desktop notes.

## 3. Standardize Identity Verification for Password Resets

Helpdesk desks are prime targets for social engineering. Never reset a password or enroll a new MFA device solely because a caller sounds urgent.

### Practical Verification Rules

1. Require requests to originate from a verified internal ticketing channel whenever possible.
2. For locked-out users calling by phone, verify identity through a pre-registered callback number or manager approval.
3. Log every credential reset with timestamp, technician ID, and verification method.

## 4. Keep Patch Cadence Boring and Predictable

Automate OS, browser, and PDF reader updates on a predictable weekly window. Pair automated patching with a simple monthly compliance check so offline laptops do not drift months behind critical security fixes.`,
  },
];

async function seed(): Promise<void> {
  const adminUsername = process.env.ADMIN_USERNAME?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminUsername || !adminPassword) {
    throw new Error(
      'ADMIN_USERNAME and ADMIN_PASSWORD must be set in your .env file before running `npm run seed`.',
    );
  }

  if (!USERNAME_REGEX.test(adminUsername)) {
    throw new Error(
      'ADMIN_USERNAME must be 3-32 characters and contain only letters, numbers, dots, underscores, or hyphens.',
    );
  }

  if (adminPassword.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  if (adminPassword.length < 12) {
    console.warn(
      'Warning: ADMIN_PASSWORD is shorter than 12 characters. Consider using a stronger passphrase for production.',
    );
  }

  const existingAdmin = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(eq(users.username, adminUsername))
    .limit(1);

  if (existingAdmin.length > 0) {
    console.log(`Admin account "${adminUsername}" already exists. Skipping user creation.`);
  } else {
    const passwordHash = await hashPassword(adminPassword);
    await db.insert(users).values({
      username: adminUsername,
      passwordHash,
      createdAt: new Date(),
    });
    console.log(`Created admin account "${adminUsername}".`);
  }

  const postCountRows = await db.select({ total: count() }).from(posts);
  const existingPostCount = postCountRows[0]?.total ?? 0;

  if (existingPostCount === 0) {
    const now = Date.now();
    for (const sample of SAMPLE_POSTS) {
      const timestamp = new Date(now - sample.offsetDays * 24 * 60 * 60 * 1000);
      await db.insert(posts).values({
        title: sample.title,
        slug: sample.slug,
        excerpt: sample.excerpt,
        content: sample.content,
        tags: sample.tags,
        status: sample.status,
        createdAt: timestamp,
        updatedAt: timestamp,
        publishedAt: timestamp,
      });
    }
    console.log(`Seeded ${SAMPLE_POSTS.length} sample IT Support articles.`);
  } else {
    console.log(
      `Posts table already contains ${existingPostCount} record(s). Skipping sample articles.`,
    );
  }
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    client.close();
  });
