@docs-page
Feature: The API docs page
  As a developer
  I want the docs page to show the API it describes, let me switch between APIs and servers
  So that I read and try the right API

  Scenario: The page shows the first API of its definition menu
    Given I am on the API docs
    Then the API title should be "Library API"
    And the API version should be "1.4.0"
    And the API description format should be "OAS 3.1"
    And the API definition "Library API" should be chosen
    And the chosen server should be "/api/v1"

  Scenario: Switching to the other API definition
    Given I am on the API docs
    When I choose the API definition "Notes API"
    Then the API title should be "Notes API"
    And the API description format should be "OAS 3.0"
    And the operation "GET /notes" should be listed
    And the operation "GET /books" should not be listed
    When I choose the API definition "Library API"
    Then the API title should be "Library API"

  Scenario: A link can open the other API definition
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    Then the API definition "Notes API" should be chosen
    And the API title should be "Notes API"

  Scenario: Loading an API description by its address
    Given I am on the API docs at "/explore"
    Then the API title should be "Library API"
    When I load the API description from "/openapi/notes.json"
    Then the API docs should be loaded
    And the API title should be "Notes API"

  # The browser logs the 404 of the missing address: not the page's fault.
  @js-off
  Scenario: An address with no API description shows the error
    Given I am on the API docs at "/explore"
    When I explore the API description at "/openapi/missing.json"
    Then the API docs should show the error "Failed to load API definition"
    And the API docs should show the error "Fetch error"
    And the API docs should show the error "/openapi/missing.json"

  Scenario: The chosen server is the one Try it out calls
    Given I am on the API docs
    When I choose the server "Version 2 (adds the X-Api-Version header)"
    Then the chosen server should be "/api/v2"
    When I try out the operation "GET /authors"
    And I execute the operation
    Then the shown response code should be 200
    And the shown request URL should end with "/api/v2/authors"
    And the shown response header "x-api-version" should contain "2"

  Scenario: A server variable changes the computed address
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    Then the computed server address should be "/notes-api/v1"
    When I set the server variable "version" to "v2"
    Then the computed server address should be "/notes-api/v2"
    When I execute the operation "GET /notes"
    Then the shown request URL should end with "/notes-api/v2/notes"
    And the shown response header "x-notes-version" should contain "v2"
