// The Exact preview (#74): a frontend-only Amplify app with no Git connection, plus the GitHub role that may
// deploy to it. GitHub Actions builds exact/ (Exact's tools are Rust, too heavy for an Amplify build) and uploads
// dist/ as a manual deployment (.github/workflows/exact.yml). The live VerdeDulce app is not touched.
//
//   cd infra/exact-preview && npm ci && npx cdk diff && npx cdk deploy
//
// Hosting rules come from exact/amplify-hosting.json, which exact/scripts/amplify-hosting.mjs writes from the
// build's routes. The deploy job applies that file on every push; this stack sets it at creation.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { App, CfnOutput, Stack, aws_amplify as amplify, aws_iam as iam } from 'aws-cdk-lib';

const REPO = 'epiphanyapps/VerdeDulce';
// The repo signs OIDC tokens with GitHub's immutable subject (owner and repo ids), per
// `gh api repos/epiphanyapps/VerdeDulce/actions/oidc/customization/sub`. Trust both spellings, as quickmenuapp does.
const IMMUTABLE_REPO = 'epiphanyapps@7298208/VerdeDulce@839962789';
const BRANCH = 'epic-exact'; // the Amplify branch name (no slash); the Git branch is epic/exact

type Rule = { source: string; target: string; status: string };
type Header = { pattern: string; headers: { key: string; value: string }[] };
const hosting: { customRules: Rule[]; customHeaders: Header[] } = JSON.parse(
  readFileSync(resolve(__dirname, '../../../exact/amplify-hosting.json'), 'utf8'),
);

// Amplify takes custom headers as the YAML of a customHttp.yml.
const customHeaders = [
  'customHeaders:',
  ...hosting.customHeaders.flatMap((h) => [
    `  - pattern: '${h.pattern}'`,
    '    headers:',
    ...h.headers.flatMap((kv) => [`      - key: '${kv.key}'`, `        value: '${kv.value}'`]),
  ]),
].join('\n');

const app = new App();
const stack = new Stack(app, 'VerdeDulceExactPreview', {
  env: { account: '902034749111', region: 'us-east-1' },
  description: 'Verde Dulce: Exact preview site (epic #72, issue #74)',
});

const site = new amplify.CfnApp(stack, 'Site', {
  name: 'VerdeDulce-exact',
  description: 'Exact preview of verdedulce.com, deployed from GitHub Actions on epic/exact',
  platform: 'WEB',
  customRules: hosting.customRules,
  customHeaders,
});
const branch = new amplify.CfnBranch(stack, 'Branch', {
  appId: site.attrAppId,
  branchName: BRANCH,
  stage: 'DEVELOPMENT',
  enableAutoBuild: false,
});

// GitHub Actions on epic/exact may deploy to this branch and nothing else.
const github = iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
  stack, 'GitHub', `arn:aws:iam::${stack.account}:oidc-provider/token.actions.githubusercontent.com`,
);
const role = new iam.Role(stack, 'DeployRole', {
  roleName: 'verdedulce-exact-preview-deploy',
  description: 'GitHub Actions (epiphanyapps/VerdeDulce, epic/exact) deploys the Exact preview',
  assumedBy: new iam.WebIdentityPrincipal(github.openIdConnectProviderArn, {
    StringEquals: {
      'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
      'token.actions.githubusercontent.com:sub': [REPO, IMMUTABLE_REPO].map((r) => `repo:${r}:ref:refs/heads/epic/exact`),
    },
  }),
});
role.addToPolicy(new iam.PolicyStatement({
  actions: ['amplify:CreateDeployment', 'amplify:StartDeployment', 'amplify:GetJob', 'amplify:ListJobs'],
  resources: [`arn:aws:amplify:${stack.region}:${stack.account}:apps/${site.attrAppId}/branches/${BRANCH}`,
    `arn:aws:amplify:${stack.region}:${stack.account}:apps/${site.attrAppId}/branches/${BRANCH}/*`],
}));
// The deploy job applies exact/amplify-hosting.json, so new pages' rewrites ship with them.
role.addToPolicy(new iam.PolicyStatement({
  actions: ['amplify:UpdateApp', 'amplify:GetApp'],
  resources: [`arn:aws:amplify:${stack.region}:${stack.account}:apps/${site.attrAppId}`],
}));

new CfnOutput(stack, 'AppId', { value: site.attrAppId });
new CfnOutput(stack, 'Url', { value: `https://${BRANCH}.${site.attrDefaultDomain}` });
new CfnOutput(stack, 'DeployRoleArn', { value: role.roleArn });
