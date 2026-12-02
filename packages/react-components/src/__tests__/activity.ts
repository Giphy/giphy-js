import React, { ComponentType, ReactNode } from 'react'

// Production and Cypress retain React 18 types; Jest maps React to 19.2 for Activity.
export const { Activity } = React as typeof React & {
    Activity: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }>
}
