@must-fail
Feature: Try it out and Authorize assertions that must fail
  Each scenario asserts something that is not true on the demo; its last step must fail with the message its
  description announces and a hint. tests/check-must-fail.js runs them.

  Scenario: A parameter the operation does not take
    Fails with: The operation "GET /books" has no parameter "page".
    Given I am on the API docs
    When I try out the operation "GET /books"
    And I set the parameter "page" to "2"

  Scenario: A value the menu does not offer
    Fails with: The parameter "genre" cannot be "poetry".
    Given I am on the API docs
    When I try out the operation "GET /books"
    And I set the parameter "genre" to "poetry"

  Scenario: A step about the operation before one is open
    Fails with: No operation is open in this scenario.
    Given I am on the API docs
    When I execute the operation

  Scenario: A response before Execute
    Fails with: The operation "GET /authors" shows no response.
    Given I am on the API docs
    When I try out the operation "GET /authors"
    Then the shown response code should be 200

  Scenario: A wrong response code
    Fails with: The shown response code is 401, not 201.
    Given I am on the API docs
    When I try out the operation "POST /books"
    And I execute the operation
    Then the shown response code should be 201

  Scenario: Words the response body does not hold
    Fails with: The shown response body does not contain "Moby Dick".
    Given I am on the API docs
    When I execute the operation "GET /books"
    Then the shown response body should contain "Moby Dick"

  Scenario: A wrong JSON value
    Fails with: The shown response value "0.title" is "The Quiet Harbour", not "Counting Rivers".
    Given I am on the API docs
    When I execute the operation "GET /books"
    Then the shown response value "0.title" should be "Counting Rivers"

  Scenario: A header the response does not have
    Fails with: The shown response has no header "x-api-version".
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    When I execute the operation "GET /notes"
    Then the shown response header "x-api-version" should contain "1"

  Scenario: A wrong request URL
    Fails with: does not end with "/api/v2/authors".
    Given I am on the API docs
    When I execute the operation "GET /authors"
    Then the shown request URL should end with "/api/v2/authors"

  Scenario: A curl command without the key
    Fails with: The shown curl command does not contain "X-API-Key".
    Given I am on the API docs
    When I execute the operation "GET /books"
    Then the shown curl command should contain "X-API-Key"

  Scenario: A request the page did not refuse
    Fails with: The page did not refuse the request of "GET /authors".
    Given I am on the API docs
    When I execute the operation "GET /authors"
    Then the request should be refused with "Required field is not provided"

  Scenario: A request body field the form does not have
    Fails with: The request body has no field "isbn".
    Given I am on the API docs at "/?urls.primaryName=Notes%20API"
    When I try out the operation "POST /notes"
    And I set the request body field "isbn" to "123"

  Scenario: A scheme the dialog does not offer
    Fails with: The authorization dialog offers no scheme "OAuth".
    Given I am on the API docs
    When I authorize "OAuth" with the value "x"

  Scenario: One value for basic auth
    Fails with: The scheme "BasicAuth" takes a username and a password, not one value.
    Given I am on the API docs
    When I authorize "BasicAuth" with the value "editor"

  Scenario: An account the suite does not know
    Fails with: There is no account "reviewer".
    Given I am on the API docs
    When I authorize "ApiKeyAuth" as "reviewer"

  Scenario: A scheme that is not authorized
    Fails with: The scheme "BearerAuth" is not authorized.
    Given I am on the API docs
    When I authorize "ApiKeyAuth" as "editor"
    Then the scheme "BearerAuth" should be authorized

  Scenario: Logout of a scheme that is not authorized
    Fails with: The scheme "ApiKeyAuth" is not authorized; there is nothing to log out of.
    Given I am on the API docs
    When I log out of "ApiKeyAuth"

  Scenario: A closed Authorize lock before any sign-in
    Fails with: The Authorize button shows an open lock, not a closed lock.
    Given I am on the API docs
    Then the Authorize button should show a closed lock
