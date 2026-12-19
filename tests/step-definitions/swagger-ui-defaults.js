'use strict';

// What this pack sets up for every scenario, and the entry point of the package (`main`). Not a step file.
//
// "The operation" of a scenario starts empty: the steps that expand or try out an operation set it.

const { Before } = require('@cucumber/cucumber');

Before(function () {
  this.apiDocsOperation = null;
});
