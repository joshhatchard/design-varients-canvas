import type { InterviewQuestion } from '@shared/types'

/**
 * Built-in question banks. Used when the AI can't be reached or returns junk,
 * so the interview still works offline, and as the local source for a brief
 * when the model never produces one. Each question maps to a brief field.
 */

export type DesignBriefField =
  | 'productName'
  | 'productDescription'
  | 'audience'
  | 'personality'
  | 'references'
  | 'avoid'
  | 'answers'

export type PageBriefField = 'purpose' | 'sections' | 'content' | 'notes'

export interface BankQuestion<F extends string> extends InterviewQuestion {
  field: F
}

export const PROJECT_QUESTIONS: BankQuestion<DesignBriefField>[] = [
  {
    id: 'bank_name',
    field: 'productName',
    question: 'What is the product called?',
    kind: 'text',
    placeholder: 'e.g. Northwind',
  },
  {
    id: 'bank_what',
    field: 'productDescription',
    question: 'In one or two sentences, what does it do?',
    kind: 'text',
    placeholder: 'e.g. A shared inbox for small support teams',
  },
  {
    id: 'bank_audience',
    field: 'audience',
    question: 'Who is it for?',
    kind: 'single',
    options: ['Consumers', 'Small businesses', 'Enterprise teams', 'Developers', 'Creators'],
  },
  {
    id: 'bank_feel',
    field: 'personality',
    question: 'How should it feel? Pick a few.',
    kind: 'multi',
    options: ['Calm', 'Bold', 'Playful', 'Premium', 'Technical', 'Friendly', 'Editorial'],
    suggestion: 'Calm',
  },
  {
    id: 'bank_refs',
    field: 'references',
    question: 'Any products or sites whose look you like?',
    kind: 'text',
    placeholder: 'e.g. Linear, Stripe, Notion',
  },
  {
    id: 'bank_avoid',
    field: 'avoid',
    question: 'Anything it should never look like?',
    kind: 'text',
    placeholder: 'e.g. corporate stock photos, neon gradients',
  },
  {
    id: 'bank_color',
    field: 'answers',
    question: 'Is there a brand colour to start from?',
    kind: 'color',
    options: ['#0D99FF', '#7C3AED', '#16A34A', '#E11D48', '#F59E0B', '#111827'],
  },
  {
    id: 'bank_type',
    field: 'answers',
    question: 'What kind of type suits it?',
    kind: 'font',
    options: ['Inter', 'Geist', 'DM Sans', 'Playfair Display', 'Space Grotesk', 'IBM Plex Sans'],
    suggestion: 'Inter',
  },
]

/** Sections to offer for common page types, matched on the page name or request. */
const PAGE_SECTIONS: [RegExp, string[]][] = [
  [/pric|plan|billing/i, ['Plan cards', 'Feature comparison', 'FAQ', 'Testimonials', 'Final CTA']],
  [
    /landing|home|marketing/i,
    ['Hero', 'Social proof', 'Features', 'How it works', 'Testimonials', 'Footer CTA'],
  ],
  [/about|team|story/i, ['Mission', 'Story', 'Team', 'Values', 'Careers CTA']],
  [/contact|support|help/i, ['Contact form', 'Office details', 'FAQ', 'Live chat prompt']],
  [/dashboard|overview|analytics/i, ['KPI cards', 'Charts', 'Recent activity', 'Quick actions']],
  [
    /log ?in|sign ?(in|up)|register|auth/i,
    ['Form', 'Social sign-in', 'Brand panel', 'Legal links'],
  ],
  [
    /setting|account|preference/i,
    ['Profile', 'Notifications', 'Billing', 'Security', 'Danger zone'],
  ],
  [/blog|article|post|news/i, ['Featured post', 'Post grid', 'Categories', 'Newsletter signup']],
  [/checkout|cart|payment/i, ['Order summary', 'Shipping', 'Payment', 'Trust badges']],
  [/onboard|welcome|get started/i, ['Welcome', 'Steps', 'Progress', 'Skip option']],
  [/profile|user/i, ['Header', 'Stats', 'Activity', 'Edit profile']],
  [/feature|product/i, ['Hero', 'Feature grid', 'Deep dives', 'Comparison', 'CTA']],
]

const DEFAULT_SECTIONS = ['Header', 'Main content', 'Call to action', 'Footer']

export function suggestSections(pageName: string, request = ''): string[] {
  const hay = `${pageName} ${request}`
  return PAGE_SECTIONS.find(([re]) => re.test(hay))?.[1] ?? DEFAULT_SECTIONS
}

export function pageQuestions(pageName: string, request = ''): BankQuestion<PageBriefField>[] {
  const sections = suggestSections(pageName, request)
  return [
    {
      id: 'bank_purpose',
      field: 'purpose',
      question: `What should the ${pageName} page get people to do?`,
      kind: 'text',
      placeholder: 'e.g. Pick a plan and start a trial',
      suggestion: request || undefined,
    },
    {
      id: 'bank_sections',
      field: 'sections',
      question: 'Which sections should it have?',
      kind: 'multi',
      options: sections,
      suggestion: sections.slice(0, 3).join(', '),
    },
    {
      id: 'bank_content',
      field: 'content',
      question: 'Any real content to use (plan names, prices, headlines)?',
      kind: 'text',
      placeholder: 'e.g. Free, Pro $12/mo, Team $30/mo',
    },
    {
      id: 'bank_notes',
      field: 'notes',
      question: 'Anything else I should know, or a page you want it to feel like?',
      kind: 'text',
      placeholder: 'e.g. Keep it short, like Linear’s pricing page',
    },
  ]
}
