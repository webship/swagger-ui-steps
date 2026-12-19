@authorize
Feature: Authorize on the API docs page
  As a developer reading the API docs
  I want to sign in with an API key, a bearer token or a username and password
  So that Try it out sends my credentials, and I can sign out again

  Background:
    Given I am on the API docs

  Scenario: The page offers the schemes of the API description
    Then the Authorize button should show an open lock
    And the authorization dialog should offer "ApiKeyAuth"
    And the authorization dialog should offer "BearerAuth"
    And the authorization dialog should offer "BasicAuth"
    And the operation "POST /books" should show an open lock
    And the operation "GET /books" should show no lock

  Scenario: An API key closes the locks and is sent with Try it out
    When I authorize "ApiKeyAuth" as "editor"
    Then the scheme "ApiKeyAuth" should be authorized
    And the Authorize button should show a closed lock
    And the operation "POST /books" should show a closed lock
    When I try out the operation "POST /books"
    And I execute the operation
    Then the shown response code should be 201
    And the shown response value "createdBy" should be "editor"
    And the shown curl command should contain "X-API-Key: demo-key-editor"

  # The browser logs the API's 4xx answer this scenario asks for as "Failed to load resource": not the page's fault.
  @js-off
  Scenario: Logout removes the credentials
    When I authorize "ApiKeyAuth" as "editor"
    And I log out of "ApiKeyAuth"
    Then the scheme "ApiKeyAuth" should not be authorized
    And the Authorize button should show an open lock
    When I try out the operation "POST /books"
    And I execute the operation
    Then the shown response code should be 401
    And the shown curl command should not contain "X-API-Key"

  Scenario: A bearer token signs in as its account
    When I authorize "BearerAuth" with the value "demo-token-administrator"
    And I execute the operation "GET /me"
    Then the shown response code should be 200
    And the shown response value "username" should be "administrator"
    And the shown response value "signedInWith" should be "bearer"
    And the shown curl command should contain "Authorization: Bearer"

  Scenario: Basic auth with the account's username and password
    When I authorize "BasicAuth" as "viewer"
    And I execute the operation "GET /me"
    Then the shown response code should be 200
    And the shown response value "role" should be "viewer"

  # The browser logs the API's 4xx answer this scenario asks for as "Failed to load resource": not the page's fault.
  @js-off
  Scenario: The API answers by the role of the account
    When I authorize "ApiKeyAuth" as "editor"
    And I try out the operation "DELETE /books/{bookId}"
    And I set the parameter "bookId" to "3"
    And I execute the operation
    Then the shown response code should be 403
    And the shown response body should contain "may not delete books"
    When I authorize "ApiKeyAuth" as "administrator"
    And I execute the operation
    Then the shown response code should be 204

  # The browser logs the API's 4xx answer this scenario asks for as "Failed to load resource": not the page's fault.
  @js-off
  Scenario: A wrong key is refused by the API
    When I authorize "ApiKeyAuth" with the value "not-a-key"
    And I execute the operation "POST /books"
    Then the shown response code should be 401
    And the shown response header "www-authenticate" should be present

  Scenario: The authorization dialog opens and closes
    When I open the authorization dialog
    And I authorize "BearerAuth" as "editor"
    And I close the authorization dialog
    Then the scheme "BearerAuth" should be authorized
    And the scheme "ApiKeyAuth" should not be authorized
