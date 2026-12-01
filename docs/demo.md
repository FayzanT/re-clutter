# Demo in ten minutes

How to show Clutter to someone in about ten minutes: sign in, onboarding, connections, one diagram deployed to two clouds at once, a live change, and destroy. Each step names what to click, what appears, and one sentence to say. The times come from a dry run on real AWS and VEXXHOST.

Pick one of two setups. **Local** costs nothing and shows sign-up and onboarding. **Real clouds** shows real AWS and VEXXHOST, with a team that is already linked.

## Before the demo (not part of the ten minutes)

| | Local | Real clouds |
| --- | --- | --- |
| Clouds | LocalStack and DevStack running (`npm run localstack -- start`, `npm run devstack -- start`, `npm run devstack -- route`) | a real AWS account linked and a VEXXHOST project connected, once (`backend/devserver/README.md` § Real clouds from this machine) |
| Clutter | `npm run stop -- --wipe` (an empty database, so onboarding shows), then `npm run dev -- --aws localstack` | `npm run dev`; its first line must say real AWS |
| Browser | one window at <http://localhost:3000>, signed out | signed in at `/dev/login`, on the linked team's Projects page |
| Check | `npm run doctor` says DevStack answers | Connections shows both clouds Verified; both clouds hold nothing of Clutter's |

On real clouds the run costs a few cents: the servers live for about five minutes.

## The ten minutes

| Time | Do | What appears | Say |
| --- | --- | --- | --- |
| 0:00 | Open <http://localhost:3000>. Move the pointer over the hero; scroll to **See how each cloud builds it** and switch Blocks, AWS, OpenStack. | The landing page; the same diagram as each cloud builds it. | "You draw once, in plain blocks. Clutter writes the Terraform for each cloud you link." |
| 1:00 | **Local:** sign in at `/dev/login`. Answer the four onboarding steps: experience, team name, first cloud (**Not sure yet**), **Full app**, **Open the editor**. **Real clouds:** open the team switcher, **New team**, to show the team step, then switch back to the linked team. | The editor opens on "My first project", with "Get to your first deploy". | "A new user is in the editor within a minute, with a working example." |
| 2:30 | **Local:** **Connect a cloud**, **Amazon Web Services**, **Connect local AWS**; then **OpenStack**, **Connect local OpenStack**. **Real clouds:** open **Connections** to show both Verified, then **New diagram**, **Full app**. | Both connections say "Clutter checked it and it works". | "Users link their own accounts. AWS through a role they create, OpenStack through an application credential. Clutter holds no passwords." |
| 3:30 | **View as** AWS, then OpenStack. | On OpenStack the bucket, function, table and API are marked "Not on OpenStack". | "Not every cloud builds everything, and Clutter says so before anything runs." |
| 4:00 | **Deploy** tab, **Add deployment**, the OpenStack connection. | It suggests running the four AWS-only blocks on AWS; the card reads "openstack + AWS". | "One deployment, two clouds: servers on OpenStack, the serverless part on AWS." |
| 4:30 | **Preview code**, then **Plan**. | The Terraform files per cloud; "Plan: … to add". | "You can read every line before it runs." |
| 5:00 | **Deploy**, then **Deploy** in the confirmation. Talk while it runs (90 seconds to 3 minutes on real clouds). | The confirmation lists what each cloud builds (and the NAT gateway's cost, when all of it runs on AWS); the card goes Applying, then Live; "Built 10 blocks (48 cloud resources)". | "Each run gets keys that last an hour at most, and only for this account." |
| 6:45 | In **What was built**, **Open** the website, then **Open** the API. **Real clouds:** Chrome stops at "not secure", because the page uses http; choose **Continue to site**. | The web page (on OpenStack) and the API's answer (on AWS). | "Both clouds, one diagram, working together." |
| 7:15 | Select **web**, set **Size** to **medium**, **Save**, then **Update** (40 to 80 seconds). **Local:** skip this step; DevStack has no disk room for it on **Full app**. | "Changes not deployed yet", then "Built 10 blocks (1 changed)"; the page is away while the server restarts (about 20 seconds on VEXXHOST), then opens again. | "Changes are plans too: only what changed is touched." |
| 8:15 | **Destroy**, **Destroy for good** (about 30 seconds). | "Destroyed"; "What was built" is gone. | "One click removes everything the deployment built." |
| 9:00 | The project's **Deployments** tab; a card's **Show log**, **Copy**. | Every deployment with its state; the plain log. | "Everything is visible: what ran, where, and what it did." |

## The seven-minute story

The same product told as a story, on real clouds, with the waiting time filled. It uses the same screens as the ten minutes above.

**Who it is about:** Alberta 2514640, the client. Imagine it wants its servers with a Canadian provider (VEXXHOST, Montreal), and an order API it does not have to keep a server running for (AWS, Canada Central). Today that is two consoles, two languages of settings and two bills to understand.

**Before:** in a diagram named **Same site, two clouds**, use **Web server** with two deployments, one on the OpenStack connection and one on the AWS connection, both Live (each took under a minute). Open each website once, and choose **Continue to site**, so Chrome does not stop you in front of people. In a second diagram, **Full app, split**, add the split deployment and leave it undeployed. Use one AWS account for the whole demo, one whose owner agreed to it.

| Time | Do | Say |
| --- | --- | --- |
| 0:00 | Landing page: switch Blocks, AWS, OpenStack | "Alberta's app needs two clouds. Each has its own console and its own words for the same things. Clutter lets them draw it once." |
| 0:20 | **Connections** | "These are Alberta's own accounts. On AWS they made a role for us; on OpenStack, a credential that can be revoked. We hold no passwords." |
| 0:40 | **Full app, split**: **View as** AWS, then OpenStack. Then **Deploy** tab | "The app has files, an API, a function and a table too. OpenStack here does not build those four, and Clutter says so before anything runs. So one deployment uses both clouds." |
| 1:10 | **Deploy**, read the confirmation, check it names the AWS account you mean, **Deploy** | "It lists exactly what each cloud will build, in their accounts." |
| 1:15 | **The wait, 1:30 to 3:00.** First **Same site, two clouds**: **Open** both websites | "While that builds: one drawing, built twice, once on OpenStack and once on AWS. Nothing was redrawn." |
| 2:15 | Back to **Full app, split**: tell the blocks (next table), pointing at each | "Here is what each piece is for." |
| 3:20 | **Preview code**, the AWS tab, `cross.tf`. Then **Watch the log** | "You can read every line. This file is where the two clouds meet." |
| 4:10 | Live. **Open** the API, then **Open** the website (if it is not Live yet, stay on the log) | "The API answers from AWS with sample code. The page comes from a server on OpenStack. One diagram." |
| 4:45 | **web**, a larger **Size**, **Save**, **Update** (40 to 80 seconds; the site is away about 20). Show "Being updated" | "Only what changed is updated. While it restarts, Clutter stops offering the link." |
| 5:00 | While it updates: the OpenStack dashboard's servers, then the AWS console's function and table (tabs opened beforehand) | "Their own consoles show the same thing. The names start with the same code, so it is one deployment." |
| 6:10 | **Destroy**, **Destroy for good** (about 35 seconds) | "Everything it built, in both clouds, is gone. Alberta pays for minutes, and leaves nothing behind." |
| 7:00 | The **Destroyed** card | "One drawing, every cloud they link, and their own accounts throughout." |

If the live deploy is slow or refused, go on with the two Web server sites, which are already up, and come back.

### What to say about each block

Start with what it is: "Think of an online orders app. People visit the website, the database and files sit behind it, and an API looks up orders. This template builds the cloud side of that. The code inside is a sample, and your team puts its own app there." It is a start, not a finished app: the sample code does not read the table yet, and its link to the table is read-only, so it cannot save orders.

| Block in Full app | Runs on | Say |
| --- | --- | --- |
| **app-net** (network) | OpenStack | "A private area. Servers inside it can find each other." |
| **web** (VM, public) | OpenStack | "The server people visit. Its startup script serves the page." |
| **web-fw** (firewall) | OpenStack | "Who may reach web: the web and SSH ports. Clutter warns that SSH is open to everyone." |
| **db** (VM, private) | OpenStack | "The database server. It has no public address." |
| **db-fw** (firewall) | OpenStack | "Only the private network may reach the database." |
| **db-data** (volume) | OpenStack | "An extra disk on db, separate from the server's own." |
| **files** (bucket) | AWS | "File storage. **web** gets a key that can only read it." |
| **orders-api** (HTTP API) | AWS | "A web address that calls the function. No server to keep running." |
| **orders** (function) | AWS | "Code that runs when called. It starts as a sample until you upload yours." |
| **orders-table** (table) | AWS | "Where orders are kept. The function reads it." |

**How the clouds talk.** One line crosses clouds: **web** to **files**. Clutter makes a key on AWS that can only read that bucket, puts it on the OpenStack server, and deletes it on Destroy. **orders-api**, **orders** and **orders-table** talk only inside AWS. **web** and **db** talk inside the OpenStack network. Be exact if asked: the sample page does not show a file from the bucket, and the website does not call the API. Show the crossing in the card's key line and in `cross.tf`.

**If someone asks how blocks connect in general:** "Blocks talk only where you draw a line. Inside one cloud, Clutter wires it with that cloud's own network and permissions. Across clouds, it hands over the one thing needed: an address, or a key that can only read."

| Line | On one cloud | Across two clouds |
| --- | --- | --- |
| VM to VM | gets its private address | gets its public address, so the target must be public |
| VM to bucket or table | may read it (on AWS, through the server's own role) | gets a key that can only read it, made for that line and deleted on Destroy |
| VM to network, volume to VM, firewall to VM | yes | no: both sit on one cloud |
| API to function, function to bucket or table | yes, on AWS | no: both sit on one cloud |

**Before and now.** System A, the capstone, builds a diagram on AWS only, as one deployment. Now one diagram can have a deployment on each linked cloud, separate copies that share nothing, or one deployment over two clouds, joined by the lines that can cross. Up to two runs go at the same time, and a third waits.

### Which template to show

| Template | Shows | Use it for |
| --- | --- | --- |
| **Web server** (4 blocks) | one drawing, deployed separately to AWS and to OpenStack | the simple opening |
| **Full app** (10 blocks, every kind of block) | a whole app; its logos read AWS, or AWS + OpenStack: AWS alone builds all of it, and **Add deployment** on OpenStack offers the other four blocks to AWS | the main act |
| **Hybrid** (4 blocks) | the cloud crossing alone, already split | a short fallback |

**Connection, deployment, connector.** A *connector* is a kind of cloud (AWS, OpenStack). A *connection* is one account you linked, so each is added by itself: one AWS account, another AWS account, one OpenStack project. A *deployment* is where one diagram is built, and it can use more than one connection. **openstack + devinacc** is one deployment on two connections, and the card shows both logos. Each block is built once: the servers are on OpenStack, with no copy on AWS. The same diagram can have several deployments, for example one on each of two AWS accounts.

### Where to see it in each cloud

Open these in tabs before the demo, signed in to the account the confirmation names. Everything one deployment builds starts with the same code, a **c** and eight characters (its servers are named like **c1234abcd-web**), so filter each list by it. The code stays the same after Destroy and a new Deploy.

| Page | Full app, split | Link |
| --- | --- | --- |
| VEXXHOST servers | web and db | <https://dashboard.vexxhost.net/project/instances/> |
| VEXXHOST network picture | app-net, its router and both servers | <https://dashboard.vexxhost.net/project/network_topology/> |
| VEXXHOST firewalls | web-fw and db-fw | <https://dashboard.vexxhost.net/project/security_groups/> |
| VEXXHOST disks | db-data | <https://dashboard.vexxhost.net/project/volumes/> |
| VEXXHOST public addresses | web's address | <https://dashboard.vexxhost.net/project/floating_ips/> |
| AWS functions | orders | <https://ca-central-1.console.aws.amazon.com/lambda/home?region=ca-central-1#/functions> |
| AWS tables | orders-table | <https://ca-central-1.console.aws.amazon.com/dynamodbv2/home?region=ca-central-1#tables> |
| AWS APIs | orders-api | <https://ca-central-1.console.aws.amazon.com/apigateway/main/apis?region=ca-central-1> |
| AWS buckets | files | <https://us-east-1.console.aws.amazon.com/s3/buckets?region=ca-central-1> |
| AWS servers | none for the split; one for **Same site, two clouds** | <https://ca-central-1.console.aws.amazon.com/ec2/home?region=ca-central-1#Instances:instanceState=running> |

VEXXHOST opens on the last region its menu chose: set it to the connection's region (the menu at the top left) first, or every list looks empty.

### What a user can build

There are eight kinds of block, and a diagram can hold several of each kind. **Full app** uses all eight kinds in its ten blocks.

| Block | What a user sets | AWS | OpenStack |
| --- | --- | --- | --- |
| VM | size, public or private, startup script, SSH key | yes | yes |
| Network | address range, internet for private servers | yes | yes |
| Firewall | open ports, who may connect | yes | yes |
| Volume | size | yes | yes |
| Bucket | keep old versions | yes | not here |
| Function | memory, time limit, their own code (.zip) | yes | not here |
| Table | key and its type | yes | not here |
| HTTP API | description, calls from websites | yes | not here |

A line between two blocks means something: a VM reads a bucket or a table, a function reads a table or a bucket, an API calls a function, a server gets another's address. Clutter writes the permission or the address for it.

| A user wants | In Clutter |
| --- | --- |
| One server, fast | **Single server** or **Web server** |
| An API with no server | **Serverless API**, then upload code to the function |
| An app on one cloud | **Two-tier app** on AWS or OpenStack, **Full app** on AWS |
| The same app on two clouds | two deployments of one diagram |
| One app over two clouds | one deployment, blocks placed on both (**Full app**, **Hybrid**) |
| Their own software on a server | the VM's startup script |
| To change a running app | edit, **Save**, **Update** |
| To build less on one cloud | leave blocks out of that deployment |
| To keep the code | **Preview code**, then copy or download the Terraform |
| To stop paying | **Destroy** |

Do not say the possibilities are endless. Say: "Eight blocks, combined as you need, on the accounts you link. A startup script or your own function code decides what they do."

## If something goes wrong

| Problem | Do |
| --- | --- |
| A server's size goes down on VEXXHOST | OpenStack refuses a smaller disk, and the card says so. Destroy, change the size, and deploy again. On AWS, scaling down works. |
| Anything is deploying | Never stop Clutter, let the laptop sleep or run it out of memory until the card says Live or Failed. A server being created at that moment can be left in the cloud, where Destroy cannot find it. |
| A deploy takes long | Keep talking through steps 6:45 and 9:00 on another diagram; come back. |
| The website does not open | Open it from the card, not from an old tab: a resized server on AWS gets a new address. On DevStack, run `npm run devstack -- route` again after this machine restarts. |
| A real cloud refuses something | The card leads with the cloud's reason and a line of advice. Show it: it is part of the product. Then **Destroy**. |
| No internet, or a cloud is down | Switch to the local setup, or deploy to the **Mock cloud** (Connections, **Test cloud**, token `mock-valid-token`): it builds nothing, and every screen still works, but there is no website to open. |

## After the demo

Real clouds: check each cloud holds nothing of Clutter's (the run's Destroy does this; the clouds' own consoles confirm it). Local: `npm run stop` keeps the data; `npm run stop -- --wipe` clears it.
