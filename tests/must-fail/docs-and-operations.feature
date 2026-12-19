@must-fail
Feature: Docs page and operation assertions that must fail
  Each scenario asserts something that is not true on the demo; its last step must fail with the message its
  description announces and a hint. tests/check-must-fail.js runs them.

  Scenario: A wrong API title
    Fails with: The API title is "Library API", not "Pet Store".
    Given I am on the API docs
    Then the API title should be "Pet Store"

  Scenario: A wrong description format
    Fails with: The API description format is "OAS 3.1", not "OAS 2.0".
    Given I am on the API docs
    Then the API description format should be "OAS 2.0"

  Scenario: An API the definition menu does not offer
    Fails with: The definition menu has no API "Orders API".
    Given I am on the API docs
    When I choose the API definition "Orders API"

  Scenario: An address box on a page with a definition menu
    Fails with: The docs page has no address box in its top bar.
    Given I am on the API docs
    When I load the API description from "/openapi/notes.json"

  Scenario: An error on a page that loaded
    Fails with: The API docs show no error "Not Found".
    Given I am on the API docs
    Then the API docs should show the error "Not Found"

  Scenario: A server the menu does not offer
    Fails with: The server menu has no server "/api/v9".
    Given I am on the API docs
    When I choose the server "/api/v9"

  Scenario: A wrong computed server address
    Fails with: The computed server address is "/notes-api/v1", not "/notes-api/v2".
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    Then the computed server address should be "/notes-api/v2"

  Scenario: A wrong count of operations
    Fails with: The API docs list 8 operation(s), not 3.
    Given I am on the API docs
    Then the API docs should list 3 operations

  Scenario: A tag the page does not show
    Fails with: The API docs show no tag "orders".
    Given I am on the API docs
    Then the tag "orders" should be listed

  Scenario: An operation the page does not show
    Fails with: The API docs show no operation "PUT /books".
    Given I am on the API docs
    Then the operation "PUT /books" should be listed

  Scenario: An operation that is not deprecated
    Fails with: The operation "GET /books" is not marked deprecated.
    Given I am on the API docs
    Then the operation "GET /books" should be deprecated

  Scenario: A lock that is open
    Fails with: The operation "POST /books" shows an open lock, not a closed lock.
    Given I am on the API docs
    Then the operation "POST /books" should show a closed lock

  Scenario: A wrong deep link
    Fails with: The deep link is "#/books/getBook", not "#/books/listBooks".
    Given I am on the API docs
    When I expand the operation "GET /books/{bookId}"
    Then the deep link should be "#/books/listBooks"

  Scenario: A response code the operation does not document
    Fails with: The operation "GET /authors" documents no response 404.
    Given I am on the API docs
    Then the operation "GET /authors" should document the response code 404

  Scenario: A schema property that is not there
    Fails with: The schema "Book" has no property "isbn".
    Given I am on the API docs
    Then the schema "Book" should have the property "isbn"

  Scenario: A property that is not required
    Fails with: The property "tags" of the schema "Note" is not marked required.
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    Then the schema "Note" should have the required property "tags"
