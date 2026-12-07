import { LandingFooter } from './components/LandingFooter'
import { LandingHeader } from './components/LandingHeader'
import { LandingHero } from './components/LandingHero'
import { LoanSteps } from './components/LoanSteps'
import { RolesSection } from './components/RolesSection'
import { WhatIsHidden } from './components/WhatIsHidden'

export default function LandingPage() {
  return (
    <main className='bg-background text-foreground min-h-screen'>
      <LandingHeader />
      <LandingHero />
      <WhatIsHidden />
      <LoanSteps />
      <RolesSection />
      <LandingFooter />
    </main>
  )
}
