import {defineConfig, defineSingleton} from 'sanity'
import {structureTool} from 'sanity/structure'
import {schemaTypes} from './schemaTypes'
import {structure} from './structure'

export default defineConfig({
  name: 'default',
  title: 'Fifty-Three Minutes',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID || 'replace-me',
  dataset: process.env.SANITY_STUDIO_DATASET || 'production',
  plugins: [structureTool({structure})],
  schema: {types: schemaTypes},
  document: {
    singletons: [
      defineSingleton({documentId: 'landingPage', schemaType: 'landingPage', title: 'Landing page'}),
      // Dotted id: documents under a sub-path are never readable without a token,
      // so the recipient addresses stay private even though the free plan's dataset is public.
      defineSingleton({
        id: 'bookingNotifications',
        documentId: 'private.bookingNotifications',
        schemaType: 'bookingNotifications',
        title: 'Booking notifications',
      }),
    ],
    // Booking requests arrive from the website form only.
    newDocumentOptions: (prev) => prev.filter((t) => t.templateId !== 'bookingRequest'),
    actions: (prev, ctx) =>
      ctx.schemaType === 'bookingRequest'
        ? prev.filter(({action}) => !['duplicate', 'unpublish'].includes(action as string))
        : prev,
  },
})
