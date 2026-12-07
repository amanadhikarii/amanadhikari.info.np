# A simple approach to network troubleshooting

When a device cannot connect to a network, it is tempting to change several settings immediately. A better approach is to work step by step, starting with the simplest checks and moving toward more detailed investigation.

This is a general learning note. The exact commands and checks you use will depend on the operating system and network environment.

## 1. Understand the problem first

Before changing anything, identify what is not working.

- Is only one device affected, or are several devices affected?
- Is the problem limited to one website or application?
- Is the device connected to Wi-Fi or Ethernet?
- Did anything change recently, such as a cable, access point, router or configuration?

A clear problem statement makes troubleshooting much easier.

## 2. Check the physical and local connection

For a wired connection, check that the cable is seated correctly and that the network interface shows a link. For Wi-Fi, confirm that the device is connected to the expected wireless network and is within a suitable range.

Also check whether the network adapter is enabled.

## 3. Check the IP configuration

Confirm that the device has a valid IP address, subnet mask and default gateway.

On Windows, you can use:

```powershell
ipconfig /all
```

On Linux, you can use:

```bash
ip address
ip route
```

Look for an unexpected address, missing default route or incorrect configuration. Do not assume that every network uses the same address range.

## 4. Test connectivity in layers

A useful sequence is:

1. Test the local TCP/IP stack.
2. Test the device's default gateway.
3. Test a known external IP address, if permitted.
4. Test DNS name resolution.
5. Test the specific application or website.

For example, the following commands can help:

```bash
ping <default-gateway>
nslookup example.com
```

A failed ping does not always prove that a device is unreachable because some networks block ICMP. Interpret results in the context of the environment.

## 5. Change one thing at a time

Record what you observe, make one controlled change, and test again. If several settings are changed together, it becomes difficult to know which change fixed the problem—or caused a new one.

## 6. Keep useful notes

For each issue, record:

- The reported symptom
- Which devices or users are affected
- Relevant IP configuration
- Tests performed and their results
- Any configuration changes
- Whether service was restored

Good notes help with handovers and make repeated issues easier to investigate.

## Final thought

Network troubleshooting is a process of collecting evidence and narrowing down possibilities. Start with the scope of the problem, verify the connection and IP settings, test one layer at a time, and document what you learn.

*I'll continue adding practical networking and cybersecurity notes as I work through more labs and projects.*
