@try-it-out
Feature: Try it out
  As a developer reading the API docs
  I want to fill in an operation's parameters and request body and execute it
  So that I see what the API answers, and the request the page built

  Background:
    Given I am on the API docs

  Scenario: Query parameters go into the request URL
    When I try out the operation "GET /books"
    And I set the parameter "limit" to "2"
    And I set the parameter "genre" to "science"
    And I execute the operation
    Then the shown response code should be 200
    And the shown request URL should end with "/api/v1/books?limit=2&genre=science"
    And the shown response value "0.title" should be "Maps of the Small Stars"
    And the shown response body should not contain "The Quiet Harbour"
    And the shown response header "x-total-count" should contain "3"
    And the shown response header "content-type" should contain "application/json"

  # The browser logs the API's 4xx answer this scenario asks for as "Failed to load resource": not the page's fault.
  @js-off
  Scenario: A path parameter, and the answer for an id that does not exist
    When I try out the operation "GET /books/{bookId}"
    And I set the parameter "bookId" to "4"
    And I execute the operation
    Then the shown response code should be 200
    And the shown response value "author" should be "Tomas Lind"
    When I set the parameter "bookId" to "99"
    And I execute the operation
    Then the shown response code should be 404
    And the shown response value "detail" should be "No book with the id 99."

  Scenario: The page refuses to send a request without a required value
    When I try out the operation "GET /books/{bookId}"
    And I execute the operation
    Then the request should be refused with "Required field is not provided"
    And the parameter "bookId" should be marked as invalid

  Scenario: The page checks a value against the description before sending it
    When I try out the operation "GET /books"
    And I set the parameter "limit" to "500"
    And I execute the operation
    Then the request should be refused with "Value must be less than or equal to 50"
    And the parameter "limit" should be marked as invalid
    When I set the parameter "limit" to "50"
    And I execute the operation
    Then the shown response code should be 200
    And the parameter "limit" should not be marked as invalid

  Scenario: A JSON request body
    When I authorize "BearerAuth" as "editor"
    And I try out the operation "POST /books"
    And I set the request body to:
      """
      {
        "title": "Paper Boats",
        "authorId": 3,
        "genre": "science"
      }
      """
    And I execute the operation
    Then the shown response code should be 201
    And the shown response value "title" should be "Paper Boats"
    And the shown response value "author" should be "Hana Sato"
    And the shown curl command should contain "Content-Type: application/json"
    And the shown curl command should contain "Paper Boats"

  # The browser logs the API's 4xx answer this scenario asks for as "Failed to load resource": not the page's fault.
  @js-off
  Scenario: A form request body, and the API's refusal of a missing field
    When I authorize "ApiKeyAuth" as "editor"
    And I try out the operation "POST /books"
    And I choose the request content type "application/x-www-form-urlencoded"
    And I set the request body field "title" to "Night Trains"
    And I set the request body field "authorId" to "9"
    And I execute the operation
    Then the shown response code should be 422
    And the shown response body should contain "No author with the id 9"
    When I set the request body field "authorId" to "1"
    And I execute the operation
    Then the shown response code should be 201
    And the shown curl command should contain "application/x-www-form-urlencoded"

  Scenario: A list parameter, and a clear and a cancel
    When I choose the API definition "Notes API"
    And I try out the operation "GET /notes"
    And I set the parameter "tag" to "club, shelves"
    And I execute the operation
    Then the shown response code should be 200
    And the shown request URL should contain "tag=club&tag=shelves"
    And the shown response body should contain "Shelf labels"
    And the shown response body should not contain "Late returns"
    When I clear the response
    And I cancel trying out the operation
    Then the operation "GET /notes" should be expanded

  Scenario: A file in a multipart request body
    When I choose the API definition "Notes API"
    And I try out the operation "POST /notes/{noteId}/attachments"
    And I set the parameter "noteId" to "2"
    And I attach the file "notes.txt" to the request body field "file"
    And I set the request body field "caption" to "Label sizes"
    And I execute the operation
    Then the shown response code should be 201
    And the shown response value "filename" should be "notes.txt"
    And the shown response value "caption" should be "Label sizes"
