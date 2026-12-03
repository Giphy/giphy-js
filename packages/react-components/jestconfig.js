// Keep Activity's React 19 runtime isolated from the React 18 Cypress suite.
module.exports = {
    ...require('../../jestconfig-base.js'),
    displayName: 'react-components Activity',
    testEnvironment: 'jsdom',
    // The shared default also collects helpers under __tests__ as test suites.
    testRegex: '\\.spec\\.tsx$',
    moduleNameMapper: {
        '^react$': require.resolve('react-activity-test'),
        '^react-dom/client$': require.resolve('react-dom-activity-test/client'),
    },
}
