@schemas
Feature: The schemas of the API docs
  As a developer
  I want to read the data shapes of the API
  So that I know which fields a request needs and an answer carries

  Scenario: A JSON Schema of an OpenAPI 3.1 description
    Given I am on the API docs
    Then the schema "Book" should be listed
    And the schema "Note" should not be listed
    When I expand the schema "NewBook"
    Then the schema "NewBook" should have the required property "title"
    And the schema "NewBook" should have the property "genre"
    And the schema "NewBook" should not have the property "id"
    When I collapse the schema "NewBook"

  Scenario: A model of an OpenAPI 3.0 description
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    Then the schema "Note" should be listed
    And the schema "Note" should have the required property "title"
    And the schema "Note" should have the property "tags"
    And the schema "Note" should not have the property "author"
