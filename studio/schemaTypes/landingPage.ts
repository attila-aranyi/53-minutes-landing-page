import {defineField, defineType} from 'sanity'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'

// Every field maps to one data-cms marker in index.html. Empty fields fall back to the
// built-in copy (content/defaults.json), so a half-filled document never breaks the page.

const text = (name: string, title: string, opts: {rows?: number; description?: string; max?: number} = {}) =>
  defineField({
    name,
    title,
    type: opts.rows ? 'text' : 'string',
    ...(opts.rows ? {rows: opts.rows} : {}),
    description: opts.description,
    validation: (rule) => (opts.max ? rule.max(opts.max).warning(`Over ${opts.max} characters may break the layout`) : rule),
  })

/** The emphasised words must appear in the sentence, or the page shows it without the accent. */
const partOf = (name: string, title: string, sibling: string, description: string) =>
  defineField({
    name,
    title,
    type: 'string',
    description,
    validation: (rule) =>
      rule.custom((value, ctx) => {
        if (!value) return true
        const whole = (ctx.parent as Record<string, unknown> | undefined)?.[sibling]
        return typeof whole === 'string' && whole.includes(value as string)
          ? true
          : `Must be copied exactly from “${sibling}”`
      }),
  })

const section = (name: string, title: string, fields: ReturnType<typeof defineField>[]) =>
  defineField({name, title, type: 'object', group: name, options: {collapsible: false}, fields})

export const landingPage = defineType({
  name: 'landingPage',
  title: 'Landing page',
  type: 'document',
  icon: DocumentTextIcon,
  groups: [
    {name: 'hero', title: 'Top', default: true},
    {name: 'above', title: 'How it works'},
    {name: 'below', title: 'Process Studio'},
    {name: 'measured', title: 'Results'},
    {name: 'horizon', title: 'Horizon'},
    {name: 'visit', title: 'Booking'},
    {name: 'nav', title: 'Menu'},
    {name: 'footer', title: 'Footer'},
    {name: 'seo', title: 'Search & sharing'},
  ],
  fields: [
    section('hero', 'Top of the page', [
      text('headline', 'Headline', {max: 70}),
      partOf('headlineEmphasis', 'Words in amber italics', 'headline', 'Copy the last words of the headline exactly, e.g. “measured.”'),
      text('lede', 'Intro', {rows: 3, max: 220}),
      text('fact', 'Proof line', {rows: 2, max: 110}),
      partOf('factHighlight', 'Figure in green', 'fact', 'Copy the measured value exactly, e.g. “12 minutes”'),
      text('secondaryCta', 'Second button', {max: 30}),
    ]),
    section('above', 'How it works', [
      text('heading', 'Heading', {max: 50}),
      partOf('headingEmphasis', 'Words in amber italics', 'heading', 'Copy from the heading exactly'),
      text('body', 'Text', {rows: 4, max: 260}),
      text('hint', 'Small hint', {max: 80}),
    ]),
    section('below', 'Process Studio', [
      text('heading', 'Heading', {max: 50}),
      partOf('headingEmphasis', 'Words in amber italics', 'heading', 'Copy from the heading exactly'),
      text('body', 'Text', {rows: 4, max: 260}),
    ]),
    section('measured', 'Results', [
      text('heading', 'Heading', {max: 50}),
      defineField({name: 'beforeMinutes', title: 'Minutes before', type: 'number', validation: (r) => r.positive().integer()}),
      defineField({
        name: 'afterMinutes',
        title: 'Minutes after',
        type: 'number',
        validation: (r) =>
          r.positive().custom((v, ctx) => {
            const before = (ctx.parent as {beforeMinutes?: number} | undefined)?.beforeMinutes
            return v == null || before == null || (v as number) <= before ? true : 'Must not be more than “Minutes before”'
          }),
      }),
      text('source', 'Source note', {rows: 2, max: 140}),
      text('hint', 'Small hint', {max: 90}),
    ]),
    section('horizon', 'Horizon statement', [
      text('statement', 'Statement', {rows: 2, max: 140}),
      text('question', 'Question (lights up last)', {max: 60}),
    ]),
    section('visit', 'Booking section', [
      text('heading', 'Heading', {max: 50}),
      text('body', 'Text', {rows: 3, max: 220}),
    ]),
    defineField({
      name: 'booking',
      title: 'Booking form',
      type: 'object',
      group: 'visit',
      fields: [
        text('submitLabel', 'Button', {max: 30}),
        text('consent', 'Privacy line under the form', {rows: 2, max: 200}),
        text('success', 'Message after sending', {rows: 2, max: 200}),
        text('error', 'Message if sending fails', {rows: 2, max: 160}),
      ],
    }),
    section('nav', 'Menu', [
      text('howItWorks', 'Link 1', {max: 20}),
      text('processStudio', 'Link 2', {max: 20}),
      text('results', 'Link 3', {max: 20}),
      text('bookingCta', 'Booking button (menu and top)', {max: 30}),
    ]),
    section('footer', 'Footer', [text('left', 'Left'), text('right', 'Right')]),
    section('seo', 'Search & sharing', [
      text('title', 'Browser tab title', {max: 70}),
      text('description', 'Search description', {rows: 3, max: 160}),
      text('ogTitle', 'Share title', {max: 70}),
      text('ogDescription', 'Share description', {rows: 3, max: 200}),
    ]),
  ],
  preview: {prepare: () => ({title: 'Landing page'})},
})
