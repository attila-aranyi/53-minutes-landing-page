import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: process.env.SANITY_STUDIO_PROJECT_ID || 'replace-me',
    dataset: process.env.SANITY_STUDIO_DATASET || 'production',
  },
  // Free hosted Studio at https://<hostname>.sanity.studio after `npm run deploy`
  deployment: {appId: process.env.SANITY_STUDIO_APP_ID},
  studioHost: process.env.SANITY_STUDIO_HOSTNAME || 'fifty-three-minutes',
})
